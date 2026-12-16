-- QR/WhatsApp add-on, step 2 (one-tap WhatsApp). Add-only.
-- 'opened': staff opened the message in WhatsApp; the system can't know if they pressed send,
-- so they mark it 'sent' themselves.
alter type public.message_status add value if not exists 'opened';
-- How the customer agreed to WhatsApp updates ('checkout' box), and when they switched it off.
alter table public.customers add column whatsapp_opt_in_source text;
alter table public.customers add column whatsapp_opt_out_at timestamptz;
update public.customers set whatsapp_opt_in_source = 'checkout' where whatsapp_opt_in;
create index message_log_whatsapp_todo_idx on public.message_log (status) where channel = 'whatsapp';
-- To undo: drop the index and two columns. (An enum value can't be dropped; 'opened' is harmless if unused.)
