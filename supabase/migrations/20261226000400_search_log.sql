-- Saved searches (owner, 17 Dec 2026): only the words, the dates and how many results.
-- No name, phone, account or IP address. Deleted after 12 months by the daily job.
-- Only adds a table and a new privacy notice version (the old version stays).
-- To undo: drop table public.search_log; delete from public.policy_versions where kind = 'privacy' and version = 2;
create table if not exists public.search_log (
  id bigint generated always as identity primary key,
  words text not null check (char_length(words) between 1 and 80),
  pickup_on date,
  return_on date,
  results int not null check (results >= 0),
  -- Of those, how many were free for the dates (null when no dates were chosen).
  available int check (available >= 0),
  created_at timestamptz not null default now()
);
create index if not exists search_log_created_idx on public.search_log (created_at);
alter table public.search_log enable row level security;
-- No policies: only the server (service key) reads and writes it.

-- Privacy notice, version 2 (still a draft for the lawyer): two lines about saved searches.
insert into public.policy_versions (kind, version, body_md, is_draft, published_at)
select 'privacy', 2,
       replace(
         replace(p.body_md,
           E'## Who can see it',
           E'- **Searches on our site:** the words you search for, the dates you chose and how many items were found, so we know which gear to add. We do not save your name, phone number, account or IP address with them.\n\n## Who can see it'),
         E'## Your rights',
         E'- **Saved searches are deleted after 12 months.**\n\n## Your rights'),
       true, now()
from public.policy_versions p
where p.kind = 'privacy' and p.version = 1
  and not exists (select 1 from public.policy_versions where kind = 'privacy' and version = 2);
