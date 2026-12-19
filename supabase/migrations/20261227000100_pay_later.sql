-- Owner decision (19 Dec 2026): no online ID check and no advance.
-- * "Pay at pickup": a booking is reserved at once, so a held booking may move straight to confirmed.
-- * "Pay now": the customer pays the whole rental fee by bank transfer (advance setting = 100%).
-- Undo: restore the 'held' line below without 'confirmed', and set advance back to
--   update public.settings set value = '{"percent": 30, "round_up_to": 100}' where key = 'advance';
create or replace function app.booking_transition_allowed(from_s public.booking_status, to_s public.booking_status)
returns boolean language sql immutable as $$
  select case from_s
    when 'held' then to_s in ('awaiting_review', 'awaiting_payment', 'confirmed', 'expired')
    when 'awaiting_review' then to_s in ('awaiting_payment', 'rejected', 'cancelled', 'expired')
    when 'awaiting_payment' then to_s in ('payment_review', 'confirmed', 'expired', 'cancelled')
    when 'payment_review' then to_s in ('confirmed', 'awaiting_payment', 'cancelled')
    when 'confirmed' then to_s in ('picked_up', 'cancelled', 'no_show')
    when 'picked_up' then to_s in ('returned')
    when 'returned' then to_s in ('closed')
    when 'expired' then to_s in ('confirmed')
    else false
  end
$$;

update public.settings set value = '{"percent": 100, "round_up_to": 100}' where key = 'advance';
