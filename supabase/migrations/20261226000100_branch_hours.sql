-- Opening hours per branch (owner decision 17 Dec 2026: all branches open 24 hours, 7 days).
-- Only adds a settings row. "opening_hours" is kept as the starting hours for any new branch.
-- To undo: delete from public.settings where key = 'branch_hours';
insert into public.settings (key, value, confirmed)
select 'branch_hours',
       coalesce(jsonb_object_agg(l.slug, jsonb_build_object('all_day', true, 'days', '[1,2,3,4,5,6,7]'::jsonb, 'open', '00:00', 'close', '23:30')), '{}'::jsonb),
       true
from public.locations l
where l.active
on conflict (key) do nothing;
