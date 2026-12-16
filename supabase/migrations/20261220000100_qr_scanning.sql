-- QR add-on, step 1 (docs/addon-qr-whatsapp.md, Parts A and B).
-- Only adds: new tables, new columns, new functions. Two functions are replaced so that
-- returned gear stays unavailable until it has been inspected (Part B, step 6).
-- To undo: supabase/rollback/20261220000100_qr_scanning_down.sql.

-- ---------------------------------------------------------------------------
-- Units: a short readable code (U-0042) and "reported lost or stolen".
-- ---------------------------------------------------------------------------
create sequence if not exists app.unit_short_code_seq;
grant usage on sequence app.unit_short_code_seq to service_role;

alter table public.units add column if not exists short_code text unique;
alter table public.units add column if not exists lost_at timestamptz;
alter table public.units add column if not exists lost_reason text;
alter table public.units add column if not exists lost_by uuid references auth.users (id);

-- Existing units, oldest first.
update public.units u
   set short_code = 'U-' || lpad(s.n::text, 4, '0')
  from (select id, nextval('app.unit_short_code_seq') as n from (select id from public.units where short_code is null order by created_at, id) o) s
 where u.id = s.id;

create function app.unit_short_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.short_code is null then
    new.short_code := 'U-' || lpad(nextval('app.unit_short_code_seq')::text, 4, '0');
  end if;
  return new;
end $$;
create trigger units_short_code before insert on public.units for each row execute function app.unit_short_code();

-- ---------------------------------------------------------------------------
-- QR labels. The QR holds only https://<site>/q/<code>: a random, unguessable code.
-- One active label per unit; "Replace label" retires the old code and keeps the history.
-- ---------------------------------------------------------------------------
create function app.new_label_code() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  raw bytea;
  candidate text;
begin
  loop
    raw := decode(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'hex');
    candidate := '';
    for i in 0..9 loop
      -- Bytes 0-4 of each UUID are fully random (bytes 6 and 8 carry fixed version bits).
      -- 32 letters divide 256 evenly, so every letter is equally likely.
      candidate := candidate || substr(alphabet, 1 + (get_byte(raw, case when i < 5 then i else 11 + i end) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.unit_labels where code = candidate);
  end loop;
  return candidate;
end $$;

create table public.unit_labels (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id),
  code text not null unique check (code ~ '^[A-Z2-9]{10}$'),
  active boolean not null default true,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  retired_by uuid references auth.users (id),
  retire_reason text,
  check (active or retired_at is not null)
);
create unique index unit_labels_one_active on public.unit_labels (unit_id) where active;

-- Every unit, old and new, gets a label automatically.
insert into public.unit_labels (unit_id, code)
select u.id, app.new_label_code() from public.units u
 where not exists (select 1 from public.unit_labels l where l.unit_id = u.id and l.active);

create function app.unit_first_label() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.unit_labels (unit_id, code) values (new.id, app.new_label_code());
  return new;
end $$;
create trigger units_first_label after insert on public.units for each row execute function app.unit_first_label();

create function public.replace_unit_label(p_unit uuid, p_by uuid, p_reason text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := app.new_label_code();
begin
  update public.unit_labels set active = false, retired_at = now(), retired_by = p_by, retire_reason = p_reason
   where unit_id = p_unit and active;
  insert into public.unit_labels (unit_id, code, created_by) values (p_unit, v_code, p_by);
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (p_by, 'unit.label_replaced', 'units', p_unit::text, jsonb_build_object('reason', p_reason));
  return v_code;
end $$;
revoke all on function public.replace_unit_label(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.replace_unit_label(uuid, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- Scan history: who scanned what, when, where, why and what happened. Never edited.
-- ---------------------------------------------------------------------------
create table public.scan_events (
  id bigint generated always as identity primary key,
  -- Made on the phone, so a scan sent twice after a dropped connection is saved once.
  client_id uuid not null unique,
  unit_id uuid references public.units (id),
  label_id uuid references public.unit_labels (id),
  typed text,
  method text not null check (method in ('camera', 'typed')),
  purpose text not null check (purpose in ('lookup', 'pickup', 'return', 'prepare', 'stock')),
  booking_id uuid references public.bookings (id),
  booking_item_id uuid references public.booking_items (id),
  location_id uuid references public.locations (id),
  result text not null,
  detail jsonb not null default '{}'::jsonb,
  scanned_by uuid not null references auth.users (id),
  -- When the phone saw the code (kept within a day of when the server got it).
  scanned_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index scan_events_unit_idx on public.scan_events (unit_id, scanned_at desc);
create index scan_events_booking_idx on public.scan_events (booking_id, purpose) where booking_id is not null;

create function app.scan_events_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'Scan history is never edited or deleted.';
end $$;
create trigger scan_events_no_edit before update or delete on public.scan_events for each row execute function app.scan_events_append_only();

-- ---------------------------------------------------------------------------
-- Return in two parts (Part B): items come back (Finish return), then each unit is inspected.
-- Until then the unit stays unavailable.
-- ---------------------------------------------------------------------------
alter table public.booking_items add column if not exists inspected_at timestamptz;
-- Returns finished before this change were inspected in one go.
update public.booking_items bi set inspected_at = coalesce(bi.returned_at, now())
  from public.bookings b
 where b.id = bi.booking_id and b.status in ('returned', 'closed') and bi.inspected_at is null;

create function public.finish_item_inspection(p_item uuid, p_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.booking_items set inspected_at = now() where id = p_item and inspected_at is null;
  update public.unit_reservations
     set period = tstzrange(lower(period), greatest(least(upper(period), now()), lower(period) + interval '1 minute'), '[)')
   where booking_item_id = p_item and active and kind = 'rental';
end $$;
revoke all on function public.finish_item_inspection(uuid, uuid) from public, anon, authenticated;
grant execute on function public.finish_item_inspection(uuid, uuid) to service_role;

-- move_booking: on 'returned' the rental is no longer cut short here; each unit is freed when
-- it has been inspected (finish_item_inspection). Everything else is unchanged.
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

-- extend_overdue: also keeps returned-but-not-inspected units unavailable.
create or replace function public.extend_overdue()
returns table (booking_code text, blocked_by text)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_until timestamptz := now() + interval '1 hour' + app.prep_gap();
  v_clash text;
begin
  for r in
    select ur.id, ur.unit_id, ur.period, b.code, b.status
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
    elsif r.status = 'picked_up' then
      booking_code := r.code;
      blocked_by := v_clash;
      return next;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Access: staff read; partners read their location's units; only the server writes.
-- ---------------------------------------------------------------------------
alter table public.unit_labels enable row level security;
alter table public.scan_events enable row level security;
revoke all on public.unit_labels, public.scan_events from anon, authenticated;
grant select on public.unit_labels, public.scan_events to authenticated;
grant all on public.unit_labels to service_role;
grant select, insert on public.scan_events to service_role;
grant usage, select on sequence public.scan_events_id_seq to service_role;

create policy "staff read labels" on public.unit_labels for select
  using (app.is_staff() or exists (select 1 from public.units u where u.id = unit_id and u.location_id = app.my_partner_location()));
create policy "staff read scans" on public.scan_events for select
  using (app.is_staff() or (location_id is not null and location_id = app.my_partner_location()));
