-- Coupons: whether a coupon may be added on top of the long-rental discount (owner, 17 Dec 2026).
-- Off by default: the customer then gets whichever of the two saves more. Only adds a column.
-- To undo: alter table public.coupons drop column can_combine;
alter table public.coupons add column if not exists can_combine boolean not null default false;
