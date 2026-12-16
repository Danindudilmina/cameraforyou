-- Phase 5: error monitoring without a third-party service. Server errors (instrumentation) and
-- browser errors (error pages) are written here; the owner gets one email an hour at most.
-- Only the server (service role) reads or writes it. No personal data: paths are stored
-- without their query string (booking links carry private tokens there).
create table public.error_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  source text not null check (source in ('server', 'browser')),
  message text not null,
  digest text,
  path text,
  context text,
  user_agent text
);
create index error_log_at_idx on public.error_log (at desc);
alter table public.error_log enable row level security;
revoke all on public.error_log from anon, authenticated;
grant select, insert, delete on public.error_log to service_role;

-- Keep 90 days.
select cron.schedule('cfy-trim-error-log', '17 3 * * *', $$delete from public.error_log where at < now() - interval '90 days'$$);
