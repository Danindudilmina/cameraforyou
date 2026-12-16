-- Phase 4: the counter. Pickup and return, extensions and date changes, unit swaps,
-- maintenance and personal blocks, and overdue gear kept unavailable until it is back.
-- Every reservation change still goes through the exclusion constraint on unit_reservations,
-- so no unit can ever be booked twice.

-- ---------------------------------------------------------------------------
-- One pickup and one return per booking (a retry continues the same record).
-- ---------------------------------------------------------------------------
alter table public.handovers add constraint handovers_one_per_kind unique (booking_id, kind);
alter table public.handovers add column if not exists money jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- Extension requests: the customer asks for more time, the owner approves or declines.
-- ---------------------------------------------------------------------------
create table public.extension_requests (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  old_return_at timestamptz not null,
  new_return_at timestamptz not null,
  extra_days int not null check (extra_days >= 1),
  -- Whole rupees, worked out on the server with the prices frozen on the booking.
  extra_fee int not null check (extra_fee >= 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'withdrawn')),
  customer_note text,
  decision_reason text,
  decided_by uuid references auth.users (id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (new_return_at > old_return_at)
);
create index extension_requests_booking_idx on public.extension_requests (booking_id);
create unique index extension_requests_one_pending on public.extension_requests (booking_id) where status = 'pending';
alter table public.extension_requests enable row level security;
create policy "staff manage extension requests" on public.extension_requests for all using (app.is_staff()) with check (app.is_staff());
grant all on public.extension_requests to service_role;
grant select, insert, update on public.extension_requests to authenticated;

-- Editable message wording (Settings → Messages). Empty means "use the built-in wording".
insert into public.settings (key, value) values ('message_templates', '{}')
on conflict (key) do nothing;
update public.settings set confirmed = true where key = 'message_templates';

-- ---------------------------------------------------------------------------
-- move_booking: returned gear frees its unit early (from now plus the preparation gap).
-- Everything else is as in the booking migration.
-- ---------------------------------------------------------------------------
create or replace function public.move_booking(
  p_booking uuid,
  p_to public.booking_status,
  p_by uuid default null,
  p_reason text default null,
  p_deadline timestamptz default null
) returns public.booking_status
language plpgsql security definer set search_path = '' as $$
declare
  b public.bookings;
  v_period tstzrange;
  it record;
begin
  perform app.expire_stale_bookings();
  select * into b from public.bookings where id = p_booking for update;
  if not found then
    raise exception 'Booking not found';
  end if;
  if b.status = p_to then
    return b.status;
  end if;
  if not app.booking_transition_allowed(b.status, p_to) then
    raise exception 'not_allowed' using detail = b.status::text || ' -> ' || p_to::text;
  end if;
  v_period := tstzrange(b.pickup_at, b.return_at + app.prep_gap(), '[)');

  if p_to in ('awaiting_review', 'awaiting_payment', 'payment_review', 'confirmed') then
    for it in
      select bi.id, bi.unit_id from public.booking_items bi
       where bi.booking_id = b.id and bi.item_status = 'active'
         and not exists (select 1 from public.unit_reservations r where r.booking_item_id = bi.id and r.active)
    loop
      if app.reserve_item(it.id, 'hold', v_period, coalesce(p_deadline, b.return_at), it.unit_id) is null then
        raise exception 'unavailable' using detail = b.code;
      end if;
    end loop;

    if p_to = 'confirmed' then
      update public.unit_reservations set kind = 'rental', expires_at = null
       where booking_id = b.id and active;
    else
      update public.unit_reservations set expires_at = coalesce(p_deadline, b.return_at)
       where booking_id = b.id and active;
    end if;
  elsif p_to in ('expired', 'rejected', 'cancelled', 'no_show') then
    update public.unit_reservations set active = false where booking_id = b.id and active;
  elsif p_to = 'returned' then
    -- Back early: the unit is free again after the preparation gap. Back late: keep the time used.
    update public.unit_reservations
       set period = tstzrange(lower(period), greatest(least(upper(period), now() + app.prep_gap()), lower(period) + interval '1 minute'), '[)')
     where booking_id = b.id and active and kind = 'rental';
  end if;

  update public.bookings
     set status = p_to,
         status_changed_by = p_by,
         status_reason = p_reason,
         hold_expires_at = case when p_to in ('awaiting_review', 'awaiting_payment') then p_deadline else null end,
         payment_due_at = case when p_to = 'awaiting_payment' then p_deadline
                               when p_to = 'payment_review' then b.payment_due_at else null end
   where id = b.id;
  return p_to;
end $$;
revoke all on function public.move_booking(uuid, public.booking_status, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.move_booking(uuid, public.booking_status, uuid, text, timestamptz) to service_role;

-- ---------------------------------------------------------------------------
-- Change a booking's dates (extensions and changes by the owner). The new time must be free
-- for every unit on the booking; if not, nothing changes and 'unavailable' is raised with the
-- code of the booking (or block) in the way.
-- ---------------------------------------------------------------------------
create function public.change_booking_dates(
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
revoke all on function public.change_booking_dates(uuid, timestamptz, timestamptz, int, int, uuid, text) from public, anon, authenticated;
grant execute on function public.change_booking_dates(uuid, timestamptz, timestamptz, int, int, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Swap the unit on one booking item for another unit of the same product (same location).
-- ---------------------------------------------------------------------------
create function public.swap_unit(p_item uuid, p_unit uuid, p_by uuid) returns void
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
  if not found or u.product_id <> it.product_id or u.location_id <> it.location_id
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
revoke all on function public.swap_unit(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.swap_unit(uuid, uuid, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Maintenance and personal blocks on one unit. 'unavailable' names what is in the way.
-- ---------------------------------------------------------------------------
create function public.add_unit_block(
  p_unit uuid, p_kind public.reservation_kind, p_from timestamptz, p_to timestamptz, p_reason text, p_by uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_clash text;
  v_period tstzrange;
begin
  if p_kind not in ('maintenance', 'block') then
    raise exception 'wrong_kind';
  end if;
  if p_to <= p_from then
    raise exception 'bad_dates';
  end if;
  v_period := tstzrange(p_from, p_to, '[)');
  select coalesce(b.code, r.kind::text) into v_clash
    from public.unit_reservations r left join public.bookings b on b.id = r.booking_id
   where r.unit_id = p_unit and r.active and r.period && v_period
   order by lower(r.period)
   limit 1;
  if v_clash is not null then
    raise exception 'unavailable' using detail = v_clash;
  end if;
  insert into public.unit_reservations (unit_id, kind, period, reason, created_by)
  values (p_unit, p_kind, v_period, p_reason, p_by)
  returning id into v_id;
  if p_kind = 'maintenance' then
    insert into public.maintenance (unit_id, reservation_id, reason, started_at, created_by)
    values (p_unit, v_id, p_reason, p_from, p_by);
  end if;
  return v_id;
exception when exclusion_violation then
  raise exception 'unavailable' using detail = 'another booking';
end $$;
revoke all on function public.add_unit_block(uuid, public.reservation_kind, timestamptz, timestamptz, text, uuid) from public, anon, authenticated;
grant execute on function public.add_unit_block(uuid, public.reservation_kind, timestamptz, timestamptz, text, uuid) to service_role;

-- End a block now (back in service). A block that has not started yet is removed.
create function public.end_unit_block(p_reservation uuid, p_cost int, p_notes text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.unit_reservations;
begin
  select * into r from public.unit_reservations where id = p_reservation and kind in ('maintenance', 'block') for update;
  if not found then
    raise exception 'Block not found';
  end if;
  if lower(r.period) >= now() then
    update public.unit_reservations set active = false where id = r.id;
  elsif upper(r.period) > now() then
    update public.unit_reservations set period = tstzrange(lower(r.period), now(), '[)') where id = r.id;
  end if;
  update public.maintenance set ended_at = least(now(), upper(r.period)), cost = p_cost, notes = coalesce(p_notes, notes)
   where reservation_id = r.id and ended_at is null;
end $$;
revoke all on function public.end_unit_block(uuid, int, text) from public, anon, authenticated;
grant execute on function public.end_unit_block(uuid, int, text) to service_role;

-- ---------------------------------------------------------------------------
-- Overdue gear stays unavailable until it is back (spec 7): each overdue rental is stretched to
-- one hour ahead plus the preparation gap. When the next booking is in the way, that booking is
-- reported so the owner can be alerted and offered a swap.
-- ---------------------------------------------------------------------------
create function public.extend_overdue()
returns table (booking_code text, blocked_by text)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_until timestamptz := now() + interval '1 hour' + app.prep_gap();
  v_clash text;
begin
  for r in
    select ur.id, ur.unit_id, ur.period, b.code
      from public.unit_reservations ur join public.bookings b on b.id = ur.booking_id
     where b.status = 'picked_up' and ur.active and ur.kind = 'rental' and upper(ur.period) < v_until
  loop
    select coalesce(ob.code, x.kind::text) into v_clash
      from public.unit_reservations x left join public.bookings ob on ob.id = x.booking_id
     where x.unit_id = r.unit_id and x.active and x.id <> r.id
       and x.period && tstzrange(lower(r.period), v_until, '[)')
     order by lower(x.period)
     limit 1;
    if v_clash is null then
      update public.unit_reservations set period = tstzrange(lower(r.period), v_until, '[)') where id = r.id;
    else
      booking_code := r.code;
      blocked_by := v_clash;
      return next;
    end if;
  end loop;
end $$;
revoke all on function public.extend_overdue() from public, anon, authenticated;
grant execute on function public.extend_overdue() to service_role;

select cron.schedule('cfy-extend-overdue', '*/5 * * * *', 'select public.extend_overdue()');
