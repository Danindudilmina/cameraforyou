-- The server (service key) only. Customers and staff never read saved searches directly.
-- To undo: revoke all on public.search_log from service_role;
grant all on public.search_log to service_role;
grant usage, select on sequence public.search_log_id_seq to service_role;
