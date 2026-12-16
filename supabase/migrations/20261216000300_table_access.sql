-- Table access for the website's database roles.
-- This project does not open new tables to the API automatically, so access is granted here.
-- Row-level security (in the foundation migration) still decides which rows each person sees.
-- Every later migration that adds a table must add its grants too.

-- The server (secret key) can do everything; it bypasses row-level security.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- Signed-in people: operations are allowed, row-level security decides which rows.
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Visitors who are not signed in: read the public catalogue only.
grant select on
  public.locations,
  public.categories,
  public.brands,
  public.products,
  public.product_images,
  public.kits,
  public.kit_items,
  public.policy_versions
to anon;

-- The ledgers are never edited or deleted from the website (payments: a trigger lets staff
-- decide a pending bank slip only, so update stays).
revoke delete on public.payments from authenticated;
revoke update, delete on public.audit_log, public.booking_events from authenticated;
-- Only the server writes these.
revoke insert, update, delete on public.audit_log, public.settings, public.message_log from authenticated;
grant update on public.settings to authenticated;
