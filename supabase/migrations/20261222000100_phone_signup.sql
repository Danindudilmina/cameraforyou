-- Owner decision (16 Dec 2026): customers book with name + WhatsApp number; email is optional and
-- there is no customer login (the private booking link is the access).
-- WhatsApp consent is stored here, unticked by default (addon-qr-whatsapp.md). Customers from before
-- this change have whatsapp_opt_in = false, so they stay on email only.
-- To undo: drop the two columns, and set email not null again once every row has one.
alter table public.customers alter column email drop not null;
alter table public.customers add column whatsapp_opt_in boolean not null default false;
alter table public.customers add column whatsapp_opt_in_at timestamptz;
alter table public.customers add constraint customers_contact_check
  check (email is not null or whatsapp_opt_in) not valid;
