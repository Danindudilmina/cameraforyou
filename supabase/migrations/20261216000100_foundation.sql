-- Camera For You: foundation schema (Phase 1)
-- Spec: docs/spec.md sections 6, 7, 8, 9, 11 and 13.
-- Money is whole rupees (integer). Every time is timestamptz; the app shows Asia/Colombo.

create extension if not exists btree_gist;
create extension if not exists citext;

create schema if not exists app;
grant usage on schema app to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('owner', 'staff', 'partner', 'customer');
create type public.booking_status as enum (
  'held', 'awaiting_review', 'awaiting_payment', 'payment_review', 'confirmed',
  'picked_up', 'returned', 'closed', 'expired', 'rejected', 'cancelled', 'no_show'
);
create type public.reservation_kind as enum ('rental', 'hold', 'maintenance', 'block');
create type public.unit_condition as enum ('excellent', 'good', 'fair', 'needs_repair', 'retired');
create type public.payment_kind as enum ('advance', 'balance', 'deposit_in', 'deposit_out', 'late_fee', 'damage_charge', 'refund');
create type public.payment_method as enum ('bank_transfer', 'cash', 'payhere', 'adjustment');
create type public.payment_status as enum ('pending', 'confirmed', 'rejected');
create type public.id_doc_type as enum ('nic', 'passport');
create type public.verification_status as enum ('unverified', 'pending', 'verified', 'rejected');
create type public.customer_flag as enum ('none', 'needs_approval', 'do_not_rent');
create type public.handover_kind as enum ('pickup', 'return');
create type public.message_channel as enum ('email', 'whatsapp');
create type public.message_status as enum ('queued', 'sent', 'failed');
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.policy_kind as enum ('rental_terms', 'privacy', 'cancellation');

-- ---------------------------------------------------------------------------
-- Shared trigger: updated_at
-- ---------------------------------------------------------------------------
create function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Places and people
-- ---------------------------------------------------------------------------
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  kind text not null check (kind in ('base', 'partner')),
  address text,
  map_url text,
  pickup_notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text,
  -- Partners only see bookings and units at this location.
  location_id uuid references public.locations (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (role <> 'partner' or location_id is not null)
);
create trigger profiles_touch before update on public.profiles for each row execute function app.touch_updated_at();

-- Every new login gets a customer profile; owner/staff/partner roles are set by the owner.
create function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, role) values (new.id, 'customer') on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function app.handle_new_user();

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  full_name text not null,
  phone text not null check (phone ~ '^\+947[0-9]{8}$' or phone ~ '^\+[1-9][0-9]{6,14}$'),
  email citext not null,
  verification public.verification_status not null default 'unverified',
  verified_at timestamptz,
  flag public.customer_flag not null default 'none',
  flag_reason text,
  private_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (flag = 'none' or flag_reason is not null)
);
create unique index customers_email_key on public.customers (email);
create index customers_phone_idx on public.customers (phone);
create trigger customers_touch before update on public.customers for each row execute function app.touch_updated_at();

create table public.identity_documents (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  doc_type public.id_doc_type not null,
  -- Paths in the private "identity" storage bucket. Never public, never emailed, never logged.
  front_path text,
  back_path text,
  selfie_path text,
  status public.verification_status not null default 'pending',
  review_note text,
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  delete_after date,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index identity_documents_customer_idx on public.identity_documents (customer_id);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  name_si text,
  name_ta text,
  sort_order int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  category_id uuid not null references public.categories (id),
  brand_id uuid references public.brands (id),
  name text not null,
  summary text,
  description text,
  mount text,
  sensor text,
  specs jsonb not null default '{}'::jsonb,
  in_box text[] not null default '{}',
  shoot_types text[] not null default '{}',
  search_terms text[] not null default '{}',
  daily_price int not null check (daily_price > 0),
  -- null = use the long-rental discounts from Settings
  discount_tiers jsonb,
  deposit int not null check (deposit >= 0),
  replacement_value int check (replacement_value >= 0),
  damage_info text,
  popular boolean not null default false,
  published boolean not null default false,
  archived_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_category_idx on public.products (category_id);
create trigger products_touch before update on public.products for each row execute function app.touch_updated_at();

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null,
  alt text,
  width int,
  height int,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, sort_order);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id),
  location_id uuid not null references public.locations (id),
  serial_number text not null unique,
  label text,
  condition public.unit_condition not null default 'good',
  purchase_date date,
  purchase_cost int check (purchase_cost >= 0),
  notes text,
  active boolean not null default true,
  archived_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index units_product_idx on public.units (product_id);
create trigger units_touch before update on public.units for each row execute function app.touch_updated_at();

create table public.kits (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  daily_price int not null check (daily_price > 0),
  deposit int not null check (deposit >= 0),
  published boolean not null default false,
  archived_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.kit_items (
  kit_id uuid not null references public.kits (id) on delete cascade,
  product_id uuid not null references public.products (id),
  quantity int not null default 1 check (quantity > 0),
  primary key (kit_id, product_id)
);

-- ---------------------------------------------------------------------------
-- Policies (terms, privacy, cancellation) with versions
-- ---------------------------------------------------------------------------
create table public.policy_versions (
  id uuid primary key default gen_random_uuid(),
  kind public.policy_kind not null,
  version int not null,
  body_md text not null,
  -- Drafts are shown marked as drafts until a Sri Lankan lawyer has checked them.
  is_draft boolean not null default true,
  published_at timestamptz,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  unique (kind, version)
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code citext not null unique,
  kind text not null check (kind in ('percent', 'amount')),
  value int not null check (value > 0),
  valid_from timestamptz,
  valid_to timestamptz,
  max_uses int,
  used_count int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^CFY-[A-Z2-9]{4,6}$'),
  -- The private status link uses a long random token; only its SHA-256 hash is stored.
  access_token_hash text not null unique,
  customer_id uuid not null references public.customers (id),
  location_id uuid not null references public.locations (id),
  status public.booking_status not null default 'held',
  status_changed_by uuid references auth.users (id),
  status_reason text,
  pickup_at timestamptz not null,
  return_at timestamptz not null,
  charged_days int not null check (charged_days >= 1),
  rental_fee int not null check (rental_fee >= 0),
  discount_amount int not null default 0 check (discount_amount >= 0),
  discount_reason text,
  coupon_id uuid references public.coupons (id),
  advance_amount int not null check (advance_amount >= 0),
  deposit_total int not null check (deposit_total >= 0),
  deposit_reduction_reason text,
  terms_version_id uuid references public.policy_versions (id),
  -- Prices, discounts and rules used, frozen at booking time.
  price_snapshot jsonb not null default '{}'::jsonb,
  hold_expires_at timestamptz,
  payment_due_at timestamptz,
  purpose text,
  customer_note text,
  private_notes text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (return_at > pickup_at)
);
create index bookings_customer_idx on public.bookings (customer_id);
create index bookings_status_idx on public.bookings (status);
create index bookings_pickup_idx on public.bookings (pickup_at);
create trigger bookings_touch before update on public.bookings for each row execute function app.touch_updated_at();

create table public.booking_items (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  product_id uuid not null references public.products (id),
  kit_id uuid references public.kits (id),
  unit_id uuid references public.units (id),
  daily_price int not null check (daily_price >= 0),
  deposit int not null check (deposit >= 0),
  line_total int not null check (line_total >= 0),
  item_status text not null default 'active' check (item_status in ('active', 'returned', 'missing')),
  returned_at timestamptz,
  created_at timestamptz not null default now()
);
create index booking_items_booking_idx on public.booking_items (booking_id);

-- Every status change: who, when, from what, to what. Append only.
create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings (id) on delete cascade,
  from_status public.booking_status,
  to_status public.booking_status not null,
  changed_by uuid references auth.users (id),
  reason text,
  created_at timestamptz not null default now()
);
create index booking_events_booking_idx on public.booking_events (booking_id, created_at);

-- Allowed moves (spec section 6, "Booking statuses"). "Overdue" is computed, never stored.
create function app.booking_transition_allowed(from_s public.booking_status, to_s public.booking_status)
returns boolean language sql immutable as $$
  select case from_s
    when 'held' then to_s in ('awaiting_review', 'awaiting_payment', 'expired')
    when 'awaiting_review' then to_s in ('awaiting_payment', 'rejected', 'cancelled', 'expired')
    when 'awaiting_payment' then to_s in ('payment_review', 'confirmed', 'expired', 'cancelled')
    when 'payment_review' then to_s in ('confirmed', 'awaiting_payment', 'cancelled')
    when 'confirmed' then to_s in ('picked_up', 'cancelled', 'no_show')
    when 'picked_up' then to_s in ('returned')
    when 'returned' then to_s in ('closed')
    else false
  end
$$;

create function app.booking_status_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'held' and new.created_by is null then
      raise exception 'New customer bookings start as held';
    end if;
    insert into public.booking_events (booking_id, from_status, to_status, changed_by, reason)
    values (new.id, null, new.status, coalesce(new.status_changed_by, new.created_by), new.status_reason);
    return new;
  end if;
  if new.status is distinct from old.status then
    if not app.booking_transition_allowed(old.status, new.status) then
      raise exception 'Booking % cannot move from % to %', old.code, old.status, new.status;
    end if;
    insert into public.booking_events (booking_id, from_status, to_status, changed_by, reason)
    values (new.id, old.status, new.status, new.status_changed_by, new.status_reason);
  end if;
  return new;
end $$;
create trigger bookings_status_insert after insert on public.bookings for each row execute function app.booking_status_guard();
create trigger bookings_status_update before update of status on public.bookings for each row execute function app.booking_status_guard();

-- Booking codes like CFY-7K4M (no 0, O, 1 or I, so they are easy to read out on the phone).
create function app.new_booking_code() returns text
language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
begin
  loop
    candidate := 'CFY-' || (
      select string_agg(substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1), '')
      from generate_series(1, 4)
    );
    exit when not exists (select 1 from public.bookings where code = candidate);
  end loop;
  return candidate;
end $$;

-- ---------------------------------------------------------------------------
-- Availability: one table for every claim on a unit (spec section 8)
-- ---------------------------------------------------------------------------
create table public.unit_reservations (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id),
  booking_id uuid references public.bookings (id) on delete cascade,
  booking_item_id uuid references public.booking_items (id) on delete cascade,
  kind public.reservation_kind not null,
  -- Includes the preparation gap after the rental.
  period tstzrange not null check (not isempty(period) and lower(period) is not null and upper(period) is not null),
  active boolean not null default true,
  expires_at timestamptz,
  reason text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  check (kind <> 'hold' or expires_at is not null),
  check (kind not in ('rental', 'hold') or booking_id is not null)
);

-- The same physical unit can never be claimed twice for overlapping times.
alter table public.unit_reservations
  add constraint no_double_booking
  exclude using gist (unit_id with =, period with &&)
  where (active);

create index unit_reservations_booking_idx on public.unit_reservations (booking_id);
create index unit_reservations_holds_idx on public.unit_reservations (expires_at) where active and kind = 'hold';

-- Releases holds whose time is up. Run by a scheduled job AND at the start of every reservation attempt.
create function app.release_expired_holds() returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int;
begin
  update public.unit_reservations
     set active = false
   where active and kind = 'hold' and expires_at <= now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function app.release_expired_holds() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Money: append-only ledger (spec section 9)
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id),
  customer_id uuid references public.customers (id),
  kind public.payment_kind not null,
  method public.payment_method not null,
  -- Always positive; the kind says which way the money moved.
  amount int not null check (amount > 0),
  status public.payment_status not null default 'confirmed',
  reference text,
  slip_path text,
  payhere_payment_id text unique,
  -- A correction points at the entry it corrects; old entries are never edited.
  corrects_payment_id uuid references public.payments (id),
  note text,
  recorded_by uuid references auth.users (id),
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index payments_booking_idx on public.payments (booking_id);

create function app.payments_append_only() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Payment entries are never deleted. Add a correcting entry instead.';
  end if;
  -- Only a pending bank slip may be decided (confirmed or rejected), once.
  if old.status = 'pending'
     and new.status in ('confirmed', 'rejected')
     and (new.booking_id, new.customer_id, new.kind, new.method, new.amount, new.reference, new.slip_path, new.payhere_payment_id, new.corrects_payment_id, new.created_at)
         is not distinct from
         (old.booking_id, old.customer_id, old.kind, old.method, old.amount, old.reference, old.slip_path, old.payhere_payment_id, old.corrects_payment_id, old.created_at)
  then
    return new;
  end if;
  raise exception 'Payment entries are never edited. Add a correcting entry instead.';
end $$;
create trigger payments_no_edit before update or delete on public.payments for each row execute function app.payments_append_only();

-- ---------------------------------------------------------------------------
-- Counter work: handovers, photos, damage, maintenance
-- ---------------------------------------------------------------------------
create table public.handovers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id),
  kind public.handover_kind not null,
  performed_by uuid references auth.users (id),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  checklist jsonb not null default '{}'::jsonb,
  id_checked boolean not null default false,
  signature_path text,
  agreement_pdf_path text,
  notes text
);
create index handovers_booking_idx on public.handovers (booking_id);

create table public.handover_photos (
  id uuid primary key default gen_random_uuid(),
  handover_id uuid not null references public.handovers (id) on delete cascade,
  unit_id uuid references public.units (id),
  storage_path text not null,
  note text,
  created_at timestamptz not null default now()
);

create table public.damage_reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id),
  unit_id uuid not null references public.units (id),
  handover_id uuid references public.handovers (id),
  description text not null,
  charge int not null default 0 check (charge >= 0),
  photo_paths text[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'charged', 'waived', 'disputed', 'closed')),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.maintenance (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id),
  reservation_id uuid references public.unit_reservations (id),
  reason text not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  cost int check (cost >= 0),
  notes text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Customers' extras: alerts and reviews
-- ---------------------------------------------------------------------------
create table public.availability_alerts (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  customer_id uuid references public.customers (id) on delete cascade,
  email citext not null,
  from_date date not null,
  to_date date not null,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  check (to_date >= from_date)
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  -- Only a customer with a closed booking can write one (checked by the server).
  booking_id uuid not null unique references public.bookings (id),
  customer_id uuid not null references public.customers (id),
  rating int not null check (rating between 1 and 5),
  body text,
  status public.review_status not null default 'pending',
  approved_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Messages, settings, audit
-- ---------------------------------------------------------------------------
create table public.message_log (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings (id),
  customer_id uuid references public.customers (id),
  channel public.message_channel not null,
  template text not null,
  recipient text not null,
  subject text,
  status public.message_status not null default 'queued',
  error text,
  provider_id text,
  sent_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create index message_log_booking_idx on public.message_log (booking_id);

-- Business rules from spec section 7. `confirmed` stays false until the owner confirms each one.
create table public.settings (
  key text primary key,
  value jsonb not null,
  confirmed boolean not null default false,
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id),
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_entity_idx on public.audit_log (entity, entity_id);

create function app.audit_log_append_only() returns trigger
language plpgsql as $$
begin
  raise exception 'The activity log cannot be changed.';
end $$;
create trigger audit_log_no_edit before update or delete on public.audit_log for each row execute function app.audit_log_append_only();

-- Settings changes and price/deposit changes are always logged.
create function app.audit_settings() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (coalesce(new.updated_by, auth.uid()), 'settings.update', 'settings', new.key,
          jsonb_build_object('from', old.value, 'to', new.value, 'confirmed_from', old.confirmed, 'confirmed_to', new.confirmed));
  return new;
end $$;
create trigger settings_audit after update on public.settings for each row
  when (old.value is distinct from new.value or old.confirmed is distinct from new.confirmed)
  execute function app.audit_settings();

create function app.audit_product_prices() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'product.price_change', 'products', new.id::text,
          jsonb_build_object('daily_price', jsonb_build_array(old.daily_price, new.daily_price),
                             'deposit', jsonb_build_array(old.deposit, new.deposit),
                             'discount_tiers', jsonb_build_array(old.discount_tiers, new.discount_tiers)));
  return new;
end $$;
create trigger products_price_audit after update on public.products for each row
  when (old.daily_price is distinct from new.daily_price
     or old.deposit is distinct from new.deposit
     or old.discount_tiers is distinct from new.discount_tiers)
  execute function app.audit_product_prices();

-- ---------------------------------------------------------------------------
-- Who is asking? (used by the row-level security rules below)
-- Owner, staff and partner powers need two-step verification (aal2) in this session.
-- ---------------------------------------------------------------------------
create function app.my_role() returns public.user_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

create function app.has_mfa() returns boolean
language sql stable as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

create function app.is_owner() returns boolean
language sql stable as $$
  select app.has_mfa() and app.my_role() = 'owner'
$$;

create function app.is_staff() returns boolean
language sql stable as $$
  select app.has_mfa() and app.my_role() in ('owner', 'staff')
$$;

create function app.my_partner_location() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.location_id from public.profiles p
   where p.id = auth.uid() and p.role = 'partner' and (auth.jwt() ->> 'aal') = 'aal2'
$$;

create function app.my_customer_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select c.id from public.customers c where c.auth_user_id = auth.uid()
$$;

grant execute on function app.my_role(), app.has_mfa(), app.is_owner(), app.is_staff(),
  app.my_partner_location(), app.my_customer_id() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security on every table. Nothing is visible unless a rule allows it.
-- The server uses the secret key for booking and payment work, and checks roles in code too.
-- ---------------------------------------------------------------------------
alter table public.locations enable row level security;
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.identity_documents enable row level security;
alter table public.categories enable row level security;
alter table public.brands enable row level security;
alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.units enable row level security;
alter table public.kits enable row level security;
alter table public.kit_items enable row level security;
alter table public.policy_versions enable row level security;
alter table public.coupons enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_items enable row level security;
alter table public.booking_events enable row level security;
alter table public.unit_reservations enable row level security;
alter table public.payments enable row level security;
alter table public.handovers enable row level security;
alter table public.handover_photos enable row level security;
alter table public.damage_reports enable row level security;
alter table public.maintenance enable row level security;
alter table public.availability_alerts enable row level security;
alter table public.reviews enable row level security;
alter table public.message_log enable row level security;
alter table public.settings enable row level security;
alter table public.audit_log enable row level security;

-- Public catalogue
create policy "public reads active locations" on public.locations for select using (active or app.is_staff());
create policy "owner manages locations" on public.locations for all using (app.is_owner()) with check (app.is_owner());

create policy "public reads published categories" on public.categories for select using (published or app.is_staff());
create policy "owner manages categories" on public.categories for all using (app.is_owner()) with check (app.is_owner());

create policy "public reads brands" on public.brands for select using (true);
create policy "owner manages brands" on public.brands for all using (app.is_owner()) with check (app.is_owner());

create policy "public reads published products" on public.products for select
  using ((published and archived_at is null) or app.is_staff() or app.my_partner_location() is not null);
create policy "owner manages products" on public.products for all using (app.is_owner()) with check (app.is_owner());

create policy "public reads images of visible products" on public.product_images for select
  using (exists (select 1 from public.products p where p.id = product_id));
create policy "owner manages product images" on public.product_images for all using (app.is_owner()) with check (app.is_owner());

create policy "public reads published kits" on public.kits for select using ((published and archived_at is null) or app.is_staff());
create policy "owner manages kits" on public.kits for all using (app.is_owner()) with check (app.is_owner());
create policy "public reads items of visible kits" on public.kit_items for select
  using (exists (select 1 from public.kits k where k.id = kit_id));
create policy "owner manages kit items" on public.kit_items for all using (app.is_owner()) with check (app.is_owner());

create policy "public reads published policies" on public.policy_versions for select using (published_at is not null or app.is_owner());
create policy "owner manages policies" on public.policy_versions for all using (app.is_owner()) with check (app.is_owner());

-- Units: staff see all; partners see their location; owner manages.
create policy "staff and partners read units" on public.units for select
  using (app.is_staff() or location_id = app.my_partner_location());
create policy "owner manages units" on public.units for all using (app.is_owner()) with check (app.is_owner());

-- People
create policy "read own profile" on public.profiles for select using (id = auth.uid() or app.is_staff());
create policy "owner manages profiles" on public.profiles for all using (app.is_owner()) with check (app.is_owner());

create policy "customer reads own record" on public.customers for select
  using (auth_user_id = auth.uid() or app.is_staff()
         or exists (select 1 from public.bookings b where b.customer_id = customers.id and b.location_id = app.my_partner_location()));
create policy "staff manage customers" on public.customers for all using (app.is_staff()) with check (app.is_staff());

-- ID documents: customers see their own records; staff see the record (images open only through
-- short-lived, logged links made by the server).
create policy "customer reads own id documents" on public.identity_documents for select
  using (customer_id = app.my_customer_id() or app.is_staff());
create policy "owner manages id documents" on public.identity_documents for all using (app.is_owner()) with check (app.is_owner());

-- Bookings and everything hanging off them
create policy "read bookings" on public.bookings for select
  using (customer_id = app.my_customer_id() or app.is_staff() or location_id = app.my_partner_location());
create policy "staff and partners update bookings" on public.bookings for update
  using (app.is_staff() or location_id = app.my_partner_location())
  with check (app.is_staff() or location_id = app.my_partner_location());

create policy "read booking items" on public.booking_items for select
  using (exists (select 1 from public.bookings b where b.id = booking_id
                 and (b.customer_id = app.my_customer_id() or app.is_staff() or b.location_id = app.my_partner_location())));
create policy "staff manage booking items" on public.booking_items for all using (app.is_staff()) with check (app.is_staff());

create policy "read booking events" on public.booking_events for select
  using (exists (select 1 from public.bookings b where b.id = booking_id
                 and (b.customer_id = app.my_customer_id() or app.is_staff() or b.location_id = app.my_partner_location())));

create policy "staff and partners read reservations" on public.unit_reservations for select
  using (app.is_staff() or exists (select 1 from public.units u where u.id = unit_id and u.location_id = app.my_partner_location()));
create policy "staff manage reservations" on public.unit_reservations for all using (app.is_staff()) with check (app.is_staff());

create policy "read payments" on public.payments for select
  using (customer_id = app.my_customer_id() or app.is_staff()
         or exists (select 1 from public.bookings b where b.id = booking_id and b.location_id = app.my_partner_location()));
create policy "staff record payments" on public.payments for insert with check (app.is_staff());
create policy "staff decide pending slips" on public.payments for update using (app.is_staff()) with check (app.is_staff());

create policy "staff and partners handle handovers" on public.handovers for all
  using (app.is_staff() or exists (select 1 from public.bookings b where b.id = booking_id and b.location_id = app.my_partner_location()))
  with check (app.is_staff() or exists (select 1 from public.bookings b where b.id = booking_id and b.location_id = app.my_partner_location()));
create policy "staff and partners handle handover photos" on public.handover_photos for all
  using (exists (select 1 from public.handovers h join public.bookings b on b.id = h.booking_id
                 where h.id = handover_id and (app.is_staff() or b.location_id = app.my_partner_location())))
  with check (exists (select 1 from public.handovers h join public.bookings b on b.id = h.booking_id
                 where h.id = handover_id and (app.is_staff() or b.location_id = app.my_partner_location())));

create policy "staff manage damage reports" on public.damage_reports for all using (app.is_staff()) with check (app.is_staff());
create policy "staff manage maintenance" on public.maintenance for all using (app.is_staff()) with check (app.is_staff());

create policy "customer manages own alerts" on public.availability_alerts for all
  using (customer_id = app.my_customer_id() or app.is_owner())
  with check (customer_id = app.my_customer_id() or app.is_owner());

create policy "public reads approved reviews" on public.reviews for select
  using (status = 'approved' or customer_id = app.my_customer_id() or app.is_owner());
create policy "owner moderates reviews" on public.reviews for update using (app.is_owner()) with check (app.is_owner());

create policy "owner manages coupons" on public.coupons for all using (app.is_owner()) with check (app.is_owner());

create policy "staff read message log" on public.message_log for select using (app.is_staff());

-- Settings: staff may read (to run bookings); only the owner may change them.
create policy "staff read settings" on public.settings for select using (app.is_staff());
create policy "owner changes settings" on public.settings for update using (app.is_owner()) with check (app.is_owner());

create policy "owner reads activity log" on public.audit_log for select using (app.is_owner());

-- ---------------------------------------------------------------------------
-- Private file storage. Nothing in these buckets is public; files open through links that expire in minutes.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('identity', 'identity', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('slips', 'slips', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('signatures', 'signatures', false, 2097152, array['image/png', 'image/svg+xml']),
  ('handover-photos', 'handover-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('agreements', 'agreements', false, 5242880, array['application/pdf']),
  ('product-images', 'product-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;
