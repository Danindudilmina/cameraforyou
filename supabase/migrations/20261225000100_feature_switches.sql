-- Phase 6: one on/off switch per new feature, all OFF. A feature that is off is hidden
-- from customers (and from staff menus). Only adds a row; nothing else changes.
-- Undo: delete from public.settings where key = 'features';
insert into public.settings (key, value, confirmed) values
  ('features', '{"reports": false, "kits": false, "coupons": false, "free_alerts": false, "gear_finder": false, "reviews": false}', true)
on conflict (key) do nothing;
