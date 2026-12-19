-- Add gear at pickup by scanning it (owner request, 20 Dec 2026): the unit that was scanned is the
-- one added, so no list to choose from. It must be at the booking's place and free for the whole
-- booking (the exclusion constraint on unit_reservations still makes the final check).
-- Additive only. Undo: drop function public.add_pickup_unit(uuid, uuid, int, int, int, uuid);

create function public.add_pickup_unit(
  p_booking uuid, p_unit uuid, p_daily int, p_deposit int, p_line int, p_by uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  u public.units;
  v_item uuid;
  v_got uuid;
begin
  if p_daily < 0 or p_deposit < 0 or p_line < 0 then
    raise exception 'Bad amounts';
  end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if b.status <> 'confirmed' then
    raise exception 'not_allowed' using detail = b.status::text;
  end if;
  select * into u from public.units where id = p_unit;
  if not found or u.location_id <> b.location_id or not u.active or u.archived_at is not null
     or u.condition in ('retired', 'needs_repair') then
    raise exception 'not_rentable';
  end if;

  insert into public.booking_items (booking_id, product_id, daily_price, deposit, line_total, added_at_pickup_by)
  values (b.id, u.product_id, p_daily, p_deposit, p_line, p_by)
  returning id into v_item;

  v_got := app.reserve_item(v_item, 'rental', tstzrange(b.pickup_at, b.return_at + app.prep_gap(), '[)'), null, p_unit);
  if v_got is distinct from p_unit then
    -- This exact unit isn't free (reserve_item would have picked another one): undo everything.
    raise exception 'unavailable' using detail = p_unit::text;
  end if;

  update public.bookings
     set rental_fee = rental_fee + p_line,
         deposit_total = deposit_total + p_deposit
   where id = b.id;
  return v_item;
end $$;
revoke all on function public.add_pickup_unit(uuid, uuid, int, int, int, uuid) from public, anon, authenticated;
grant execute on function public.add_pickup_unit(uuid, uuid, int, int, int, uuid) to service_role;
