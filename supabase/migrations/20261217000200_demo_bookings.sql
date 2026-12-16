-- Demo bookings (on DEMO gear) must be removable with one command, payments included.
-- Real payment entries stay append-only: never edited, never deleted.
create or replace function app.payments_append_only() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if exists (select 1 from public.bookings b where b.id = old.booking_id and b.is_demo) then
      return old;
    end if;
    raise exception 'Payment entries are never deleted. Add a correcting entry instead.';
  end if;
  -- Only a pending entry (bank slip or refund owed) may be decided (confirmed or rejected), once.
  if old.status = 'pending'
     and new.status in ('confirmed', 'rejected')
     and (new.booking_id, new.customer_id, new.kind, new.method, new.amount, new.reference, new.slip_path, new.payhere_payment_id, new.corrects_payment_id, new.created_at)
         is not distinct from
         (old.booking_id, old.customer_id, old.kind, old.method, old.amount, old.reference, old.slip_path, old.payhere_payment_id, old.corrects_payment_id, old.created_at)
  then
    return new;
  end if;
  raise exception 'Payment entries are never edited. Add a correcting entry instead.';
end $$;

-- Deleting a demo booking takes its payments and messages with it.
alter table public.payments drop constraint payments_booking_id_fkey,
  add constraint payments_booking_id_fkey foreign key (booking_id) references public.bookings (id) on delete cascade;
alter table public.message_log drop constraint message_log_booking_id_fkey,
  add constraint message_log_booking_id_fkey foreign key (booking_id) references public.bookings (id) on delete cascade;
