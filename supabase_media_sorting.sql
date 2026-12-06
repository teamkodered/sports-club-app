-- ════════════════════════════════════════════════════════════════════════
-- MEDIA LIBRARY: SORTING (in the app only -- Dropbox is never changed)
-- • media_items.discipline (KR / KRBA / PKA / F2F), category (fight / grading / training /
--   event / promo / other) and event_name are filled in automatically from the folder and
--   file names, and can be changed by hand (then auto-sorting leaves them alone).
-- • kc_media_auto_sort(): runs after each index
-- • kc_media_events(): years -> events with counts, for the "By event" view
-- Safe to run again.
-- ════════════════════════════════════════════════════════════════════════

alter table public.media_items add column if not exists discipline text;
alter table public.media_items add column if not exists category text;
alter table public.media_items add column if not exists sorted_by_hand boolean not null default false;
create index if not exists media_items_sort_idx on public.media_items (discipline, category);
create index if not exists media_items_event_idx on public.media_items (event_name);

create or replace function public.kc_media_guess_discipline(p text) returns text
language sql immutable as $$
  select case
    when p ~* '(krba|boxing|\mbox\M|boxers|\mabc\M|england boxing|white collar)' then 'KRBA'
    when p ~* '(\mpka\M|\mkids\M|junior|little|grading|belt)' then 'PKA'
    when p ~* '(fit ?ii ?fight|\mf2f\M|fitness|bootcamp|circuit)' then 'F2F'
    when p ~* '(kode ?red|\mkr\M|kickbox|k-?1|muay|wako|wkn|wkf|\misk\M|ukf)' then 'KR'
    else null end
$$;

create or replace function public.kc_media_guess_category(p text) returns text
language sql immutable as $$
  select case
    when p ~* '(grading|belt|black ?belt)' then 'grading'
    when p ~* '(fight|bout|\mvs\M|final|semi|champion|euros|europeans|worlds|world cup|nationals|\mopen\M|tournament|\mcomps?\M|competition|\mshow\M|\mring\M)' then 'fight'
    when p ~* '(training|session|class|sparring|pads|drill|seminar|camp|workout)' then 'training'
    when p ~* '(award|presentation|party|christmas|xmas|celebration|charity|open day|trip)' then 'event'
    when p ~* '(promo|advert|\mads?\M|poster|flyer|banner|logo|photoshoot|shoot)' then 'promo'
    else null end
$$;

-- the folder that names the event: the file's own folder, or the one above it when that
-- folder has a generic name (Photos, Videos, DCIM, 100APPLE, New folder…)
create or replace function public.kc_media_event_from_path(p text) returns text
language plpgsql immutable as $$
declare parts text[]; i int;
begin
  parts := string_to_array(trim(both '/' from p), '/');
  i := array_length(parts, 1) - 1;            -- last folder (the final part is the file)
  while i >= 1 and parts[i] ~* '^(photos?|pics?|pictures|images?|videos?|clips?|footage|media|dcim|camera( uploads)?|\d{3}[a-z]*|new folder( \(\d+\))?|misc|other|raw|edited|export(s)?|selects)$' loop
    i := i - 1;
  end loop;
  if i < 1 then return null; end if;
  return parts[i];
end $$;

create or replace function public.kc_media_auto_sort()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  -- admins in the app, the hourly sync (service key), or you in the Supabase SQL editor
  if not (public.kc_has_role(array['admin']) or coalesce(auth.role(), '') = 'service_role' or session_user = 'postgres') then
    raise exception 'Admins only';
  end if;
  update media_items set
    event_name = coalesce(event_name, public.kc_media_event_from_path(path)),
    discipline = coalesce(discipline, public.kc_media_guess_discipline(path)),
    category   = coalesce(category, public.kc_media_guess_category(path))
  where not sorted_by_hand
    and (event_name is null or discipline is null or category is null);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.kc_media_auto_sort() from public, anon;
grant execute on function public.kc_media_auto_sort() to authenticated, service_role;

-- years -> events, for browsing (each file once; binned / missing left out)
create or replace function public.kc_media_events()
returns table (yr int, event_name text, items int, photos int, videos int, unchecked int, usable int,
               discipline text, category text, first_taken timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.kc_has_role(array['admin']) then raise exception 'Admins only'; end if;
  return query
  select extract(year from min(m.taken_at))::int,
         coalesce(m.event_name, 'No event'),
         count(*)::int,
         count(*) filter (where m.kind = 'photo')::int,
         count(*) filter (where m.kind = 'video')::int,
         count(*) filter (where m.status = 'unchecked')::int,
         count(*) filter (where m.status = 'checked' and m.consent_ok)::int,
         mode() within group (order by m.discipline),
         mode() within group (order by m.category),
         min(m.taken_at)
  from media_items m
  where not m.missing and not m.is_duplicate and m.status <> 'binned'
  group by coalesce(m.event_name, 'No event')
  order by min(m.taken_at) desc nulls last;
end $$;
revoke all on function public.kc_media_events() from public, anon;
grant execute on function public.kc_media_events() to authenticated;

-- sort what's already indexed
select public.kc_media_auto_sort() as sorted_now
where exists (select 1 from pg_class where relname = 'media_items');
