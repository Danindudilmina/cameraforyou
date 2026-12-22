-- Shared stock (owner decision, 23 Dec 2026): with few items to rent, every place offers all the
-- gear. It is kept at Moratuwa and carried to the place on the booking. Switch: Settings → New
-- features → "Share gear between all places" (settings row "features", key "shared_stock").
-- While the switch is off, or missing, everything here behaves exactly as before.
--
-- place_notice_hours: how long it takes to get gear to each place. It is the shortest notice for a
-- pickup there, and the least time between a return at one place and a pickup at another.
--
-- Undo: supabase/rollback/20261231000100_shared_stock_down.sql

insert into public.settings (key, value, confirmed) values
  ('place_notice_hours', '{"moratuwa": 0, "bambalapitiya": 6, "galle": 24}', true)
on conflict (key) do nothing;

create function app.shared_stock() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.setting('features') ->> 'shared_stock', 'false') = 'true'
$$;

-- Time needed between two places, beyond the preparation gap already inside every reservation.
-- A place with no hours saved yet counts as a day away; the main place as none.
create function app.travel_extra(p_a uuid, p_b uuid) returns interval
language sql stable security definer set search_path = '' as $$
  select case when p_a = p_b then interval '0' else greatest(interval '0', make_interval(hours => (
      select max(coalesce((app.setting('place_notice_hours') ->> l.slug)::int, case when l.slug = 'moratuwa' then 0 else 24 end))
        from public.locations l where l.id in (p_a, p_b)
    )) - app.prep_gap()) end
$$;

-- The booking at another place that leaves too little time to carry this unit across, if any.
create function app.travel_clash(p_unit uuid, p_booking uuid, p_location uuid, p_period tstzrange) returns text
language sql stable security definer set search_path = '' as $$
  select ob.code
    from public.unit_reservations r join public.bookings ob on ob.id = r.booking_id
   where r.unit_id = p_unit and r.active and ob.id <> p_booking and ob.location_id <> p_location
     and p_period && tstzrange(lower(r.period) - app.travel_extra(ob.location_id, p_location), upper(r.period) + app.travel_extra(ob.location_id, p_location), '[)')
   order by lower(r.period)
   limit 1
$$;
revoke all on function app.shared_stock() from public, anon, authenticated;
revoke all on function app.travel_extra(uuid, uuid) from public, anon, authenticated;
revoke all on function app.travel_clash(uuid, uuid, uuid, tstzrange) from public, anon, authenticated;

-- The exclusion constraint stops overlapping bookings. This stops ones too close together at
-- different places, and answers in the same way (exclusion_violation), so the next free unit is
-- tried. The unit is locked first, so two bookings made at the same moment cannot both pass.
create function app.check_travel_time() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_place uuid;
begin
  if not new.active or new.booking_id is null or not app.shared_stock() then
    return new;
  end if;
  perform 1 from public.units where id = new.unit_id for no key update;
  select location_id into v_place from public.bookings where id = new.booking_id;
  if app.travel_clash(new.unit_id, new.booking_id, v_place, new.period) is not null then
    raise exception 'Not enough time to carry this unit between places' using errcode = 'exclusion_violation';
  end if;
  return new;
end $$;
create trigger unit_reservations_travel_time before insert or update of unit_id, active on public.unit_reservations
  for each row execute function app.check_travel_time();

-- What is in the way of moving a booking to new times (staff changes and customer extensions).
create function public.booking_clash(p_booking uuid, p_pickup timestamptz, p_return timestamptz) returns text
language sql stable security definer set search_path = '' as $$
  with me as (select id, location_id from public.bookings where id = p_booking),
  span as (select tstzrange(p_pickup, p_return + app.prep_gap(), '[)') as period),
  mine as (select r.unit_id from public.unit_reservations r where r.booking_id = p_booking and r.active)
  select coalesce(
    (select coalesce(ob.code, r.kind::text)
       from public.unit_reservations r left join public.bookings ob on ob.id = r.booking_id
      where r.active and r.unit_id in (select unit_id from mine) and r.booking_id is distinct from p_booking
        and r.period && (select period from span)
      order by lower(r.period) limit 1),
    (select app.travel_clash(m.unit_id, me.id, me.location_id, span.period) from mine m, me, span
      where app.shared_stock() and app.travel_clash(m.unit_id, me.id, me.location_id, span.period) is not null limit 1))
$$;
revoke all on function public.booking_clash(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.booking_clash(uuid, timestamptz, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- The existing functions, changed only where they looked at a unit's own place. Permissions stay.
-- ---------------------------------------------------------------------------
create or replace function app.reserve_item(
  p_item uuid, p_kind public.reservation_kind, p_period tstzrange, p_expires timestamptz, p_prefer_unit uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  it record;
  cand record;
  v_shared boolean := app.shared_stock();
begin
  select bi.id, bi.booking_id, bi.product_id, b.location_id
    into it
    from public.booking_items bi join public.bookings b on b.id = bi.booking_id
   where bi.id = p_item;

  for cand in
    select u.id
      from public.units u
     where u.product_id = it.product_id
       and (v_shared or u.location_id = it.location_id)
       and u.active and u.archived_at is null
       and u.condition not in ('retired', 'needs_repair')
       and not exists (
         select 1 from public.unit_reservations r
          where r.unit_id = u.id and r.active and r.period && p_period
       )
     order by (u.id = p_prefer_unit) desc nulls last,
              case u.condition when 'excellent' then 1 when 'good' then 2 else 3 end,
              u.created_at
  loop
    begin
      insert into public.unit_reservations (unit_id, booking_id, booking_item_id, kind, period, expires_at)
      values (cand.id, it.booking_id, it.id, p_kind, p_period, p_expires);
      update public.booking_items set unit_id = cand.id where id = it.id;
      return cand.id;
    exception when exclusion_violation then
      -- Someone else took this unit a moment ago: try the next one.
      continue;
    end;
  end loop;
  return null;
end $$;

create or replace function public.catalogue_availability(p_start timestamptz, p_end timestamptz, p_location text default 'moratuwa')
returns table (product_id uuid, total_units int, free_units int, next_free_start timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  gap interval := app.prep_gap();
  dur interval := p_end - p_start;
  v_shared boolean := app.shared_stock();
  v_place uuid;
begin
  if p_end <= p_start then
    raise exception 'Return must be after pickup';
  end if;
  select id into v_place from public.locations where slug = p_location and active;
  return query
  with u as (
    select un.id, un.product_id
    from public.units un
    join public.locations l on l.id = un.location_id
    join public.products p on p.id = un.product_id
    where un.active and un.archived_at is null and un.condition <> 'retired'
      and l.active and v_place is not null and (v_shared or l.id = v_place)
      and p.published and p.archived_at is null
  ),
  busy as (
    -- Shared stock: a booking at another place also blocks the time to carry the gear across.
    select r.unit_id,
      case when v_shared and b0.location_id <> v_place
        then tstzrange(lower(r.period) - app.travel_extra(b0.location_id, v_place), upper(r.period) + app.travel_extra(b0.location_id, v_place), '[)')
        else r.period end as period
    from public.unit_reservations r
    join u on u.id = r.unit_id
    left join public.bookings b0 on b0.id = r.booking_id
    where r.active and (r.expires_at is null or r.expires_at > now())
  ),
  unit_free as (
    select u.id, u.product_id,
      not exists (select 1 from busy b where b.unit_id = u.id and b.period && tstzrange(p_start, p_end + gap, '[)')) as free_now
    from u
  ),
  candidates as (
    -- A unit can next start when one of its reservations ends (the gap is already inside the period).
    select u.product_id, upper(b.period) as c
    from busy b join u on u.id = b.unit_id
    where upper(b.period) > p_start
  )
  select uf.product_id,
    count(*)::int as total_units,
    (count(*) filter (where uf.free_now))::int as free_units,
    case when bool_or(uf.free_now) then p_start else (
      select min(c.c) from candidates c
      where c.product_id = uf.product_id
        and exists (
          select 1 from u u2
          where u2.product_id = uf.product_id
            and not exists (select 1 from busy b2 where b2.unit_id = u2.id and b2.period && tstzrange(c.c, c.c + dur + gap, '[)'))
        )
    ) end as next_free_start
  from unit_free uf
  group by uf.product_id;
end;
$$;

create or replace function public.product_busy_days(p_product uuid, p_from date, p_to date, p_location text default 'moratuwa')
returns table (day date, reason text)
language sql stable security definer set search_path = '' as $$
  with here as (
    select id from public.locations where slug = p_location and active
  ),
  u as (
    select un.id from public.units un
    join public.locations l on l.id = un.location_id
    join public.products p on p.id = un.product_id
    where un.product_id = p_product and un.active and un.archived_at is null and un.condition <> 'retired'
      and l.active and exists (select 1 from here) and (app.shared_stock() or l.id = (select id from here)) and p.published and p.archived_at is null
  ),
  busy as (
    select r.unit_id, r.kind,
      case when app.shared_stock() and b0.location_id <> (select id from here)
        then tstzrange(lower(r.period) - app.travel_extra(b0.location_id, (select id from here)), upper(r.period) + app.travel_extra(b0.location_id, (select id from here)), '[)')
        else r.period end as period
    from public.unit_reservations r
    join u on u.id = r.unit_id
    left join public.bookings b0 on b0.id = r.booking_id
    where r.active and (r.expires_at is null or r.expires_at > now())
  ),
  days as (
    select d::date as day,
      tstzrange((d::date)::timestamp at time zone 'Asia/Colombo', ((d::date) + 1)::timestamp at time zone 'Asia/Colombo', '[)') as span
    from generate_series(p_from, least(p_to, p_from + 120), interval '1 day') d
  )
  select days.day,
    case when bool_or(r.kind = 'maintenance') then 'maintenance' else 'booked' end
  from days
  join u on true
  join busy r on r.unit_id = u.id and r.period && days.span
  where (select count(*) from u) > 0
  group by days.day
  having count(distinct u.id) = (select count(*) from u);
$$;

create or replace function public.swap_unit(p_item uuid, p_unit uuid, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  it record;
  u record;
begin
  select bi.id, bi.product_id, bi.unit_id, b.id as booking_id, b.location_id, b.status
    into it
    from public.booking_items bi join public.bookings b on b.id = bi.booking_id
   where bi.id = p_item
   for update of bi;
  if not found then
    raise exception 'Item not found';
  end if;
  if it.status not in ('awaiting_review', 'awaiting_payment', 'payment_review', 'confirmed') then
    raise exception 'not_allowed' using detail = it.status::text;
  end if;
  select * into u from public.units where id = p_unit;
  if not found or u.product_id <> it.product_id or (u.location_id <> it.location_id and not app.shared_stock())
     or not u.active or u.archived_at is not null or u.condition in ('retired', 'needs_repair') then
    raise exception 'wrong_unit';
  end if;
  begin
    update public.unit_reservations set unit_id = p_unit where booking_item_id = p_item and active;
  exception when exclusion_violation then
    raise exception 'unavailable' using detail = 'unit busy';
  end;
  update public.booking_items set unit_id = p_unit where id = p_item;
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (p_by, 'booking.swap_unit', 'booking_items', p_item::text, jsonb_build_object('from', it.unit_id, 'to', p_unit));
end $$;

create or replace function public.add_pickup_unit(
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
  if not found or (u.location_id <> b.location_id and not app.shared_stock()) or not u.active or u.archived_at is not null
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

create or replace function public.change_booking_dates(
  p_booking uuid,
  p_pickup timestamptz,
  p_return timestamptz,
  p_days int,
  p_rental_fee int,
  p_by uuid,
  p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  v_period tstzrange;
  v_clash text;
begin
  select * into b from public.bookings where id = p_booking for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if b.status not in ('awaiting_review', 'awaiting_payment', 'payment_review', 'confirmed', 'picked_up') then
    raise exception 'not_allowed' using detail = b.status::text;
  end if;
  if p_return <= p_pickup or p_days < 1 or p_rental_fee < 0 then
    raise exception 'bad_dates';
  end if;
  if b.status = 'picked_up' and p_pickup <> b.pickup_at then
    raise exception 'not_allowed' using detail = 'pickup already happened';
  end if;
  v_period := tstzrange(p_pickup, p_return + app.prep_gap(), '[)');

  select coalesce(ob.code, r.kind::text) into v_clash
    from public.unit_reservations r
    join public.unit_reservations mine on mine.unit_id = r.unit_id and mine.booking_id = b.id and mine.active
    left join public.bookings ob on ob.id = r.booking_id
   where r.active and (r.booking_id is distinct from b.id) and r.period && v_period
   limit 1;
  if v_clash is not null then
    raise exception 'unavailable' using detail = v_clash;
  end if;

  -- Shared stock: also leave time to carry the gear between places. Locking the units first means
  -- a booking being made at the same moment is seen.
  if app.shared_stock() then
    perform 1 from public.units u
      where u.id in (select r.unit_id from public.unit_reservations r where r.booking_id = b.id and r.active)
      order by u.id for no key update;
    select app.travel_clash(r.unit_id, b.id, b.location_id, v_period) into v_clash
      from public.unit_reservations r
     where r.booking_id = b.id and r.active and app.travel_clash(r.unit_id, b.id, b.location_id, v_period) is not null
     limit 1;
    if v_clash is not null then
      raise exception 'unavailable' using detail = v_clash;
    end if;
  end if;

  begin
    update public.unit_reservations set period = v_period where booking_id = b.id and active;
  exception when exclusion_violation then
    raise exception 'unavailable' using detail = 'another booking';
  end;

  update public.bookings
     set pickup_at = p_pickup,
         return_at = p_return,
         charged_days = p_days,
         rental_fee = p_rental_fee,
         price_snapshot = price_snapshot || jsonb_build_object('changes',
           coalesce(price_snapshot -> 'changes', '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
             'at', now(), 'by', p_by, 'reason', p_reason,
             'from', jsonb_build_object('pickup', b.pickup_at, 'return', b.return_at, 'days', b.charged_days, 'fee', b.rental_fee),
             'to', jsonb_build_object('pickup', p_pickup, 'return', p_return, 'days', p_days, 'fee', p_rental_fee))))
   where id = b.id;
end $$;

create or replace function public.extend_overdue()
returns table (booking_code text, blocked_by text)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_until timestamptz := now() + interval '1 hour' + app.prep_gap();
  v_clash text;
begin
  for r in
    select ur.id, ur.unit_id, ur.period, b.code, b.status, b.id as booking_id, b.location_id
      from public.unit_reservations ur
      join public.bookings b on b.id = ur.booking_id
      left join public.booking_items bi on bi.id = ur.booking_item_id
     where ur.active and ur.kind = 'rental' and upper(ur.period) < v_until
       and (b.status = 'picked_up' or (b.status = 'returned' and bi.inspected_at is null))
  loop
    select coalesce(ob.code, x.kind::text) into v_clash
      from public.unit_reservations x left join public.bookings ob on ob.id = x.booking_id
     where x.unit_id = r.unit_id and x.active and x.id <> r.id
       and x.period && tstzrange(lower(r.period), v_until, '[)')
     order by lower(x.period)
     limit 1;
    if v_clash is null then
      update public.unit_reservations set period = tstzrange(lower(r.period), v_until, '[)') where id = r.id;
      -- Shared stock: still free on paper, but too late to carry it to the next booking's place.
      if app.shared_stock() and r.status = 'picked_up' then
        v_clash := app.travel_clash(r.unit_id, r.booking_id, r.location_id, tstzrange(lower(r.period), v_until, '[)'));
        if v_clash is not null then
          booking_code := r.code;
          blocked_by := v_clash;
          return next;
        end if;
      end if;
    elsif r.status = 'picked_up' then
      booking_code := r.code;
      blocked_by := v_clash;
      return next;
    end if;
  end loop;
end $$;
