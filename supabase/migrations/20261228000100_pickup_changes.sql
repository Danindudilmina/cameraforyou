-- Changes at the pickup counter (owner request, 20 Dec 2026).
--  1. Extra gear: the customer asks for another item at pickup. A free unit at the booking's place
--     is reserved for the booking's time (the exclusion constraint on unit_reservations still
--     stops double booking), and the rental fee and deposit go up by that item's amounts.
--  2. An item added by mistake can be taken off again before the pickup is finished (only items
--     added at the counter, only while the booking is still "confirmed", only if not scanned).
-- Additive only. Undo:
--   drop function public.remove_pickup_item(uuid, uuid);
--   drop function public.add_pickup_item(uuid, uuid, int, int, int, uuid);
--   alter table public.booking_items drop column added_at_pickup_by;

alter table public.booking_items add column if not exists added_at_pickup_by uuid references auth.users (id);
comment on column public.booking_items.added_at_pickup_by is 'Set when staff added this item at the pickup counter (not part of the original booking).';

create function public.add_pickup_item(
  p_booking uuid, p_product uuid, p_daily int, p_deposit int, p_line int, p_by uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  v_item uuid;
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

  insert into public.booking_items (booking_id, product_id, daily_price, deposit, line_total, added_at_pickup_by)
  values (b.id, p_product, p_daily, p_deposit, p_line, p_by)
  returning id into v_item;

  if app.reserve_item(v_item, 'rental', tstzrange(b.pickup_at, b.return_at + app.prep_gap(), '[)'), null) is null then
    raise exception 'unavailable' using detail = p_product::text;
  end if;

  update public.bookings
     set rental_fee = rental_fee + p_line,
         deposit_total = deposit_total + p_deposit
   where id = b.id;
  return v_item;
end $$;
revoke all on function public.add_pickup_item(uuid, uuid, int, int, int, uuid) from public, anon, authenticated;
grant execute on function public.add_pickup_item(uuid, uuid, int, int, int, uuid) to service_role;

create function public.remove_pickup_item(p_item uuid, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  it public.booking_items;
  b public.bookings;
begin
  select * into it from public.booking_items where id = p_item;
  if not found or it.added_at_pickup_by is null then
    raise exception 'not_allowed' using detail = 'not added at pickup';
  end if;
  select * into b from public.bookings where id = it.booking_id for update;
  if b.status <> 'confirmed' then
    raise exception 'not_allowed' using detail = b.status::text;
  end if;
  if exists (select 1 from public.scan_events s where s.booking_item_id = it.id) then
    raise exception 'scanned' using detail = it.id::text;
  end if;

  update public.bookings
     set rental_fee = greatest(0, rental_fee - it.line_total),
         deposit_total = greatest(0, deposit_total - it.deposit)
   where id = b.id;
  -- The reservation goes with the item (on delete cascade).
  delete from public.booking_items where id = it.id;
end $$;
revoke all on function public.remove_pickup_item(uuid, uuid) from public, anon, authenticated;
grant execute on function public.remove_pickup_item(uuid, uuid) to service_role;
