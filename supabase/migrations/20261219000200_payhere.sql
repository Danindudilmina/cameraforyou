-- Phase 5: PayHere. A card payment can arrive after the payment time ran out (the customer was
-- already on PayHere's page). The booking may then be confirmed again if the gear is still free;
-- move_booking re-reserves it or raises 'unavailable' (and the owner is told to refund).
create or replace function app.booking_transition_allowed(from_s public.booking_status, to_s public.booking_status)
returns boolean language sql immutable as $$
  select case from_s
    when 'held' then to_s in ('awaiting_review', 'awaiting_payment', 'expired')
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
