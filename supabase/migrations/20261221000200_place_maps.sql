-- Owner (17 Dec 2026): map links for each place; one common staff login for all places, so Galle
-- is run like the other branches (not a partner). To undo: set map_url to null and Galle kind to 'partner'.
update public.locations set map_url = 'https://maps.app.goo.gl/ZKVEvhJ5mZoE72Sn8' where slug = 'moratuwa' and map_url is null;
update public.locations set map_url = 'https://maps.app.goo.gl/MvmCsiVVFvGRv5RL8' where slug = 'bambalapitiya';
update public.locations set map_url = 'https://maps.app.goo.gl/61rBESVGJv6dBfBG9', kind = 'base' where slug = 'galle';
