-- Undo 20261220000100_qr_scanning.sql. Run by hand only if the owner asks (scan history is lost).
-- Before running: back up (npm run backup). Bookings, units and payments are untouched.

drop trigger if exists units_first_label on public.units;
drop trigger if exists units_short_code on public.units;
drop table if exists public.scan_events;
drop table if exists public.unit_labels;
drop function if exists public.replace_unit_label(uuid, uuid, text);
drop function if exists public.finish_item_inspection(uuid, uuid);
drop function if exists app.unit_first_label();
drop function if exists app.unit_short_code();
drop function if exists app.new_label_code();
drop function if exists app.scan_events_append_only();
alter table public.booking_items drop column if exists inspected_at;
alter table public.units drop column if exists lost_by, drop column if exists lost_reason, drop column if exists lost_at, drop column if exists short_code;
drop sequence if exists app.unit_short_code_seq;

-- Then re-apply move_booking and extend_overdue from 20261218000100_counter.sql
-- (returned gear is freed at once, overdue stretching for picked_up only).
