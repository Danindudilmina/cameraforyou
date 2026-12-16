-- Starting values from docs/spec.md section 7. None is confirmed by the owner yet (confirmed = false).
-- Public launch is blocked while any setting is unconfirmed.

insert into public.settings (key, value) values
  ('opening_hours', '{"open": "09:00", "close": "19:00", "days": [1, 2, 3, 4, 5, 6, 7]}'),
  ('closed_dates', '[]'),
  ('rental_day_hours', '24'),
  ('late_grace_hours', '2'),
  ('min_notice_hours_verified', '3'),
  ('min_notice_hours_new', '24'),
  ('max_days_ahead', '90'),
  ('prep_gap_hours', '2'),
  ('long_rental_discounts', '[{"min_days": 3, "percent": 10}, {"min_days": 7, "percent": 25}]'),
  ('advance', '{"percent": 30, "round_up_to": 100}'),
  ('balance_and_deposit_due', '"pickup"'),
  ('deposit_methods', '["cash", "bank_transfer"]'),
  ('checkout_hold_minutes', '20'),
  ('review_hold', '{"hours": 24, "until_hours_before_pickup": 3}'),
  ('payment_window', '{"hours": 12, "until_hours_before_pickup": 2}'),
  ('cancellation_by_customer', '[{"min_hours_before": 48, "refund_percent": 100}, {"min_hours_before": 24, "refund_percent": 50}, {"min_hours_before": 0, "refund_percent": 0}]'),
  ('cancellation_by_us', '{"refund_percent": 100}'),
  ('late_return', '{"per_started_hours": 24, "after_grace": true, "rate": "daily"}'),
  ('id_image_retention_days', '90'),
  ('payhere_enabled', 'false'),
  ('bank_details', '{"bank": "", "branch": "", "account_name": "", "account_number": ""}')
on conflict (key) do nothing;

-- Moratuwa is the base. The Galle partner pickup point joins in month 4 (inactive until then).
insert into public.locations (slug, name, kind, active) values
  ('moratuwa', 'Moratuwa', 'base', true),
  ('galle', 'Galle', 'partner', false)
on conflict (slug) do nothing;

insert into public.categories (slug, name, sort_order) values
  ('cameras', 'Cameras', 1),
  ('lenses', 'Lenses', 2),
  ('flash-and-lighting', 'Flash & lighting', 3),
  ('batteries-and-accessories', 'Batteries & accessories', 4)
on conflict (slug) do nothing;
