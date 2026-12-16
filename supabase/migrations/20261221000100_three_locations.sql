-- Owner decision (16 Dec 2026): three pickup places at launch, each with its own gear.
-- Moratuwa (main), Bambalapitiya (own branch), Galle (partner pickup point).
-- Adds only. To undo: update public.locations set active = false where slug in ('bambalapitiya', 'galle');
insert into public.locations (slug, name, kind, active)
values ('bambalapitiya', 'Bambalapitiya', 'base', true)
on conflict (slug) do update set active = true;

update public.locations set active = true where slug = 'galle';
