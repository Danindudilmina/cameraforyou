-- Phase 6: "Tell me when it's free". Only adds columns; the table was empty and unused.
-- Undo:
--   alter table public.availability_alerts drop constraint availability_alerts_contact_check;
--   alter table public.availability_alerts drop column phone, drop column whatsapp, drop column location_id,
--     drop column pickup_at, drop column return_at, drop column cancelled_at;
--   (email "not null" can be put back only while every row has an email)

alter table public.availability_alerts alter column email drop not null;
alter table public.availability_alerts
  add column phone text,
  add column whatsapp boolean not null default false,
  add column location_id uuid references public.locations (id),
  add column pickup_at timestamptz,
  add column return_at timestamptz,
  add column cancelled_at timestamptz;
alter table public.availability_alerts
  add constraint availability_alerts_contact_check check (email is not null or phone is not null) not valid;
create index availability_alerts_open_idx on public.availability_alerts (product_id) where notified_at is null and cancelled_at is null;
