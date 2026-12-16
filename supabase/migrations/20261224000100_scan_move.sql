-- QR add-on, "Other scan jobs: Move" (docs/addon-qr-whatsapp.md, Part A).
-- Gear moving between our places is scanned when it leaves and again when it arrives.
-- Only adds: a new allowed scan purpose and two columns on units. Nothing existing changes.
--
-- To undo (only if nothing has been moved yet):
--   alter table public.units drop column moving_block, drop column moving_to, drop column moving_since;
--   alter table public.scan_events drop constraint scan_events_purpose_check;
--   alter table public.scan_events add constraint scan_events_purpose_check
--     check (purpose in ('lookup', 'pickup', 'return', 'prepare', 'stock'));

alter table public.scan_events drop constraint scan_events_purpose_check;
alter table public.scan_events add constraint scan_events_purpose_check
  check (purpose in ('lookup', 'pickup', 'return', 'prepare', 'stock', 'move'));

-- While moving: where it is going, since when, and the block that keeps it out of bookings.
alter table public.units
  add column moving_to uuid references public.locations (id),
  add column moving_since timestamptz,
  add column moving_block uuid references public.unit_reservations (id);

comment on column public.units.moving_to is 'Set while the unit is on its way to another of our places (scanned out, not yet scanned in).';
