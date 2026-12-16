-- Keep the text of each message (not login codes) so the owner can resend it exactly (spec 10).
alter table public.message_log add column if not exists body text;
alter table public.message_log add column if not exists resend_of uuid references public.message_log (id) on delete set null;
