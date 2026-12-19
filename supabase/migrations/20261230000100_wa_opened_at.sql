-- WhatsApp safety (20 Dec 2026): record when staff opened a one-tap WhatsApp message, so the admin
-- can count new WhatsApp chats per day and stop before a burst that WhatsApp treats as bulk messaging.
-- Adds one nullable column only. To undo: alter table public.message_log drop column opened_at;
alter table public.message_log add column if not exists opened_at timestamptz;
create index if not exists message_log_wa_opened on public.message_log (recipient, opened_at) where channel = 'whatsapp';
