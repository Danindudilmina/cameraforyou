-- Kits: their own long-rental discount (owner, 17 Dec 2026). Empty (null) = the shop-wide
-- long-rental discount in Settings, as before. [] = no long-rental discount. Only adds a column.
-- To undo: alter table public.kits drop column discount_tiers;
alter table public.kits add column if not exists discount_tiers jsonb;
