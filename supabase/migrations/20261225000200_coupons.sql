-- Phase 6: coupons. Only adds columns and one function; nothing existing changes.
-- Undo:
--   drop function public.claim_coupon(uuid, uuid, int);
--   alter table public.bookings drop column coupon_discount;
--   alter table public.coupons drop column min_spend, drop column note, drop column created_by;

-- Smallest rental fee (after the long-rental discount) the coupon works on. 0 = any.
alter table public.coupons add column min_spend int not null default 0 check (min_spend >= 0);
alter table public.coupons add column note text;
alter table public.coupons add column created_by uuid references auth.users (id);

-- Rupees taken off the rental fee by the coupon (never the deposit). rental_fee is after it.
alter table public.bookings add column coupon_discount int not null default 0 check (coupon_discount >= 0);

-- Puts a coupon on a new booking, one booking at a time per coupon (row lock), so a usage limit
-- can never be passed by two people at once. A use counts while the booking is not expired,
-- rejected or cancelled. Raises 'coupon_gone' when the coupon can no longer be used.
create function public.claim_coupon(p_booking uuid, p_coupon uuid, p_discount int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.coupons;
  v_used int;
begin
  select * into c from public.coupons where id = p_coupon for update;
  if not found or not c.active
     or (c.valid_from is not null and c.valid_from > now())
     or (c.valid_to is not null and c.valid_to < now()) then
    raise exception 'coupon_gone';
  end if;
  select count(*) into v_used from public.bookings
   where coupon_id = p_coupon and id <> p_booking and status not in ('expired', 'rejected', 'cancelled');
  if c.max_uses is not null and v_used >= c.max_uses then
    raise exception 'coupon_gone';
  end if;
  update public.bookings set coupon_id = p_coupon, coupon_discount = p_discount
   where id = p_booking and status = 'held' and coupon_id is null;
  if not found then
    raise exception 'coupon_gone';
  end if;
  update public.coupons set used_count = v_used + 1 where id = p_coupon;
end $$;
revoke all on function public.claim_coupon(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.claim_coupon(uuid, uuid, int) to service_role;
