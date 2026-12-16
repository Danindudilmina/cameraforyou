-- Demo data must be removable with one command (CLAUDE.md). Scan history is never edited,
-- except that scans of DEMO units or DEMO bookings may be deleted together with the demo data.
create or replace function app.scan_events_append_only() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' and (
    exists (select 1 from public.units u where u.id = old.unit_id and u.is_demo)
    or exists (select 1 from public.bookings b where b.id = old.booking_id and b.is_demo)
  ) then
    return old;
  end if;
  raise exception 'Scan history is never edited or deleted.';
end $$;
grant delete on public.scan_events to service_role;
