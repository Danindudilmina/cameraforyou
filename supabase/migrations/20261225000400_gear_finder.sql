-- Phase 6: gear finder rules the owner edits (no AI). Only adds one settings row.
-- Undo: delete from public.settings where key = 'finder_rules';
insert into public.settings (key, value, confirmed)
values (
  'finder_rules',
  '{
    "budgets": [5000, 10000, 20000],
    "types": {
      "wedding":  {"on": true, "tip": "", "picks": []},
      "portrait": {"on": true, "tip": "", "picks": []},
      "travel":   {"on": true, "tip": "", "picks": []},
      "video":    {"on": true, "tip": "", "picks": []},
      "wildlife": {"on": true, "tip": "", "picks": []},
      "events":   {"on": true, "tip": "", "picks": []}
    }
  }'::jsonb,
  true
)
on conflict (key) do nothing;
