-- A customer replying STOP must always be able to switch WhatsApp off, even with no email,
-- so "email or WhatsApp" is checked by the checkout form, not by the database.
alter table public.customers drop constraint customers_contact_check;
