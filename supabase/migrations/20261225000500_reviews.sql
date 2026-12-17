-- Phase 6: reviews. Only adds columns. Reviews are written through the server only.
-- Undo: alter table public.reviews drop column display_name, drop column gear, drop column decided_at;
alter table public.reviews
  add column display_name text,
  add column gear text,
  add column decided_at timestamptz;
create index reviews_status_idx on public.reviews (status, created_at desc);
