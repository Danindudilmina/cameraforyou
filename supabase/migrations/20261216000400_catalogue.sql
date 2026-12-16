-- Phase 2: catalogue. Availability for visitors, "works with" links, product photo storage.

-- ---------------------------------------------------------------------------
-- "Works with this": admin picks matching batteries, cards and so on.
-- Lenses and camera bodies are also matched automatically by mount.
-- ---------------------------------------------------------------------------
alter table public.products add column works_with uuid[] not null default '{}';

-- ---------------------------------------------------------------------------
-- Availability. Visitors cannot read units or reservations, so these functions answer
-- only "how many are free" and "when is it next free", never who booked what.
-- A unit is busy when an active reservation (rental, unexpired hold, maintenance or block)
-- overlaps the asked time plus the preparation gap from Settings.
-- ---------------------------------------------------------------------------
create function app.prep_gap() returns interval
language sql stable security definer set search_path = '' as $$
  select make_interval(hours => coalesce((select (value #>> '{}')::int from public.settings where key = 'prep_gap_hours'), 2));
$$;

create function public.catalogue_availability(p_start timestamptz, p_end timestamptz, p_location text default 'moratuwa')
returns table (product_id uuid, total_units int, free_units int, next_free_start timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  gap interval := app.prep_gap();
  dur interval := p_end - p_start;
begin
  if p_end <= p_start then
    raise exception 'Return must be after pickup';
  end if;
  return query
  with u as (
    select un.id, un.product_id
    from public.units un
    join public.locations l on l.id = un.location_id
    join public.products p on p.id = un.product_id
    where un.active and un.archived_at is null and un.condition <> 'retired'
      and l.slug = p_location and l.active
      and p.published and p.archived_at is null
  ),
  busy as (
    select r.unit_id, r.period
    from public.unit_reservations r
    join u on u.id = r.unit_id
    where r.active and (r.expires_at is null or r.expires_at > now())
  ),
  unit_free as (
    select u.id, u.product_id,
      not exists (select 1 from busy b where b.unit_id = u.id and b.period && tstzrange(p_start, p_end + gap, '[)')) as free_now
    from u
  ),
  candidates as (
    -- A unit can next start when one of its reservations ends (the gap is already inside the period).
    select u.product_id, upper(b.period) as c
    from busy b join u on u.id = b.unit_id
    where upper(b.period) > p_start
  )
  select uf.product_id,
    count(*)::int as total_units,
    (count(*) filter (where uf.free_now))::int as free_units,
    case when bool_or(uf.free_now) then p_start else (
      select min(c.c) from candidates c
      where c.product_id = uf.product_id
        and exists (
          select 1 from u u2
          where u2.product_id = uf.product_id
            and not exists (select 1 from busy b2 where b2.unit_id = u2.id and b2.period && tstzrange(c.c, c.c + dur + gap, '[)'))
        )
    ) end as next_free_start
  from unit_free uf
  group by uf.product_id;
end;
$$;

-- Days in a range on which no unit of a product is free at any moment of the day (Colombo time),
-- with the reason: 'booked' or 'maintenance'. Used to strike through days on the product calendar.
create function public.product_busy_days(p_product uuid, p_from date, p_to date, p_location text default 'moratuwa')
returns table (day date, reason text)
language sql stable security definer set search_path = '' as $$
  with u as (
    select un.id from public.units un
    join public.locations l on l.id = un.location_id
    join public.products p on p.id = un.product_id
    where un.product_id = p_product and un.active and un.archived_at is null and un.condition <> 'retired'
      and l.slug = p_location and l.active and p.published and p.archived_at is null
  ),
  days as (
    select d::date as day,
      tstzrange((d::date)::timestamp at time zone 'Asia/Colombo', ((d::date) + 1)::timestamp at time zone 'Asia/Colombo', '[)') as span
    from generate_series(p_from, least(p_to, p_from + 120), interval '1 day') d
  )
  select days.day,
    case when bool_or(r.kind = 'maintenance') then 'maintenance' else 'booked' end
  from days
  join u on true
  join public.unit_reservations r on r.unit_id = u.id and r.active
    and (r.expires_at is null or r.expires_at > now()) and r.period && days.span
  where (select count(*) from u) > 0
  group by days.day
  having count(distinct u.id) = (select count(*) from u);
$$;

revoke all on function app.prep_gap() from public;
grant execute on function app.prep_gap() to anon, authenticated, service_role;
grant execute on function public.catalogue_availability(timestamptz, timestamptz, text) to anon, authenticated, service_role;
grant execute on function public.product_busy_days(uuid, date, date, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Product photos: anyone can view (public bucket); only the owner adds or removes them.
-- ---------------------------------------------------------------------------
create policy "owner uploads product images" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and app.is_owner());
create policy "owner updates product images" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and app.is_owner());
create policy "owner deletes product images" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and app.is_owner());
