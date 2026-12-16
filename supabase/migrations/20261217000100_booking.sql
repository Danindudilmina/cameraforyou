-- Phase 3: booking. Spec sections 6, 7 and 8.
-- All booking changes go through the functions below, run by the server with the secret key.
-- Each one is a single transaction: either every unit is reserved or nothing is.

-- Test and demo records are marked so they can be removed with one command.
alter table public.customers add column is_demo boolean not null default false;
alter table public.bookings add column is_demo boolean not null default false;

-- ---------------------------------------------------------------------------
-- Settings helpers
-- ---------------------------------------------------------------------------
create function app.setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select value from public.settings where key = p_key
$$;
revoke all on function app.setting(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Reserve one booking item: try each free unit of the product in turn. If another booking takes a
-- unit at the same moment, the exclusion constraint refuses it and the next unit is tried.
-- Returns the unit id, or null when no unit is free.
-- ---------------------------------------------------------------------------
create function app.reserve_item(
  p_item uuid, p_kind public.reservation_kind, p_period tstzrange, p_expires timestamptz, p_prefer_unit uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  it record;
  cand record;
begin
  select bi.id, bi.booking_id, bi.product_id, b.location_id
    into it
    from public.booking_items bi join public.bookings b on b.id = bi.booking_id
   where bi.id = p_item;

  for cand in
    select u.id
      from public.units u
     where u.product_id = it.product_id
       and u.location_id = it.location_id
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
revoke all on function app.reserve_item(uuid, public.reservation_kind, tstzrange, timestamptz, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Expire bookings whose time is up and release their holds.
-- Runs every few minutes (scheduled below) AND at the start of every reservation attempt.
-- ---------------------------------------------------------------------------
create function app.expire_stale_bookings() returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  perform app.release_expired_holds();
  with stale as (
    update public.bookings
       set status = 'expired', status_reason = 'Time ran out', status_changed_by = null
     where status in ('held', 'awaiting_review', 'awaiting_payment')
       and hold_expires_at is not null and hold_expires_at <= now()
    returning id
  )
  update public.unit_reservations r set active = false
    from stale where r.booking_id = stale.id and r.active;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function app.expire_stale_bookings() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Create a booking in "held" status and reserve a unit for every item.
-- p_items: [{"product_id": uuid, "daily_price": int, "deposit": int, "line_total": int}, ...]
-- (one entry per unit; prices are worked out by the server, never the browser).
-- Raises 'unavailable' (with the product id in DETAIL) when any item has no free unit.
-- ---------------------------------------------------------------------------
create function public.create_held_booking(
  p_booking_id uuid,
  p_token_hash text,
  p_customer uuid,
  p_location uuid,
  p_pickup timestamptz,
  p_return timestamptz,
  p_items jsonb,
  p_money jsonb,
  p_hold_until timestamptz,
  p_purpose text default null,
  p_note text default null,
  p_is_demo boolean default false
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := app.new_booking_code();
  v_period tstzrange := tstzrange(p_pickup, p_return + app.prep_gap(), '[)');
  v_item jsonb;
  v_item_id uuid;
begin
  if p_return <= p_pickup then
    raise exception 'Return must be after pickup';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'No items';
  end if;

  perform app.expire_stale_bookings();

  insert into public.bookings (
    id, code, access_token_hash, customer_id, location_id, status, pickup_at, return_at,
    charged_days, rental_fee, discount_amount, discount_reason, advance_amount, deposit_total,
    terms_version_id, price_snapshot, hold_expires_at, purpose, customer_note, is_demo
  ) values (
    p_booking_id, v_code, p_token_hash, p_customer, p_location, 'held', p_pickup, p_return,
    (p_money ->> 'charged_days')::int, (p_money ->> 'rental_fee')::int, coalesce((p_money ->> 'discount_amount')::int, 0),
    p_money ->> 'discount_reason', (p_money ->> 'advance_amount')::int, (p_money ->> 'deposit_total')::int,
    nullif(p_money ->> 'terms_version_id', '')::uuid, coalesce(p_money -> 'snapshot', '{}'::jsonb), p_hold_until,
    p_purpose, p_note, p_is_demo
  );

  for v_item in select * from jsonb_array_elements(p_items) loop
    insert into public.booking_items (booking_id, product_id, daily_price, deposit, line_total)
    values (p_booking_id, (v_item ->> 'product_id')::uuid, (v_item ->> 'daily_price')::int,
            (v_item ->> 'deposit')::int, (v_item ->> 'line_total')::int)
    returning id into v_item_id;

    if app.reserve_item(v_item_id, 'hold', v_period, p_hold_until) is null then
      raise exception 'unavailable' using detail = v_item ->> 'product_id';
    end if;
  end loop;

  return v_code;
end $$;
revoke all on function public.create_held_booking(uuid, text, uuid, uuid, timestamptz, timestamptz, jsonb, jsonb, timestamptz, text, text, boolean) from public, anon, authenticated;
grant execute on function public.create_held_booking(uuid, text, uuid, uuid, timestamptz, timestamptz, jsonb, jsonb, timestamptz, text, text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- Move a booking to another status (only the moves allowed by the status table), and keep its
-- unit reservations in step:
--   awaiting_review / awaiting_payment / payment_review: holds kept until p_deadline
--   confirmed: holds become rentals (if a hold ran out, the gear is reserved again first)
--   expired / rejected / cancelled / no_show: reservations released
-- Raises 'unavailable' if gear has to be reserved again and is no longer free.
-- ---------------------------------------------------------------------------
create function public.move_booking(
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
    -- Make sure every item still holds a unit; reserve again where a hold ran out.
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
revoke all on function public.move_booking(uuid, public.booking_status, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.move_booking(uuid, public.booking_status, uuid, text, timestamptz) to service_role;

grant execute on function app.expire_stale_bookings() to service_role;

-- ---------------------------------------------------------------------------
-- Scheduled job: every 5 minutes, expire bookings whose time ran out and release their holds.
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron;
select cron.schedule('cfy-expire-holds', '*/5 * * * *', 'select app.expire_stale_bookings()');

-- ---------------------------------------------------------------------------
-- Rental terms, version 1. A DRAFT in plain English, written from the business rules in Settings.
-- It is shown marked as a draft until the owner (and a Sri Lankan lawyer) approve the final wording.
-- ---------------------------------------------------------------------------
insert into public.policy_versions (kind, version, body_md, is_draft, published_at) values (
  'rental_terms', 1,
$terms$
1. **Who can rent.** You must be 18 or over and show your original NIC (or passport for visitors) at pickup. The ID must match the one you sent us.
2. **Payment.** You pay an advance to confirm the booking. The rest of the rental fee and the refundable deposit are paid at pickup, in cash or by bank transfer.
3. **Deposit.** The deposit is returned when the gear comes back complete and undamaged. We may keep part of it to cover damage, missing items or late fees, and we will show you how we worked it out.
4. **Rental time.** A rental day is 24 hours from your pickup time. Return the gear to the same place at the agreed time.
5. **Late return.** After a short grace period, each started 24 hours late is charged as one extra day at the normal daily rate. If someone else has booked the gear after you, please tell us early.
6. **Care.** Keep the gear dry, clean and with you. Do not lend it to anyone else or take it apart. Tell us straight away if anything goes wrong.
7. **Damage and loss.** You are responsible for damage, loss or theft while the gear is with you, up to its replacement value. Report theft to the police and to us the same day.
8. **Cancelling.** If you cancel, the advance is refunded as shown on your booking page. If we have to cancel, you get everything back.
9. **Your ID.** We use your ID only to check who you are. Only the owner can see it, and the images are deleted after the time shown in our privacy notice.
$terms$,
  true, now()
) on conflict (kind, version) do nothing;
