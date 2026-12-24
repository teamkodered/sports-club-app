-- 🚫 Not for socials: the photo / video stays in the Library and can be tagged, but is never
-- suggested for a post and can't be approved for one, even when everyone in it has consent.
alter table public.media_items add column if not exists no_socials boolean not null default false;
create index if not exists media_items_no_socials_hash on public.media_items (content_hash) where no_socials;

-- identical copies of the same file always share the mark
create or replace function public.kc_media_no_socials_new() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.content_hash is not null and not new.no_socials
     and exists (select 1 from media_items o where o.no_socials and o.content_hash = new.content_hash and o.id <> new.id) then
    new.no_socials := true;
  end if;
  return new;
end $f$;
create or replace function public.kc_media_no_socials_copies() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.content_hash is not null and new.no_socials is distinct from old.no_socials then
    update media_items set no_socials = new.no_socials
    where content_hash = new.content_hash and id <> new.id and no_socials is distinct from new.no_socials;
  end if;
  return null;
end $f$;
drop trigger if exists kc_media_no_socials_new on public.media_items;
create trigger kc_media_no_socials_new before insert or update of content_hash on public.media_items for each row execute function public.kc_media_no_socials_new();
drop trigger if exists kc_media_no_socials_copies on public.media_items;
create trigger kc_media_no_socials_copies after update of no_socials on public.media_items for each row execute function public.kc_media_no_socials_copies();

CREATE OR REPLACE FUNCTION public.kc_media_events()
 RETURNS TABLE(yr integer, event_name text, items integer, photos integer, videos integer, unchecked integer, usable integer, discipline text, category text, first_taken timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not public.kc_has_role(array['admin']) then raise exception 'Admins only'; end if;
  return query
  select extract(year from min(m.taken_at))::int,
         coalesce(m.event_name, 'No event'),
         count(*)::int,
         count(*) filter (where m.kind = 'photo')::int,
         count(*) filter (where m.kind = 'video')::int,
         count(*) filter (where m.status = 'unchecked')::int,
         count(*) filter (where m.status = 'checked' and m.consent_ok and not m.no_socials)::int,
         mode() within group (order by m.discipline),
         mode() within group (order by m.category),
         min(m.taken_at)
  from media_items m
  where not m.missing and not m.is_duplicate and m.status <> 'binned'
  group by coalesce(m.event_name, 'No event')
  order by min(m.taken_at) desc nulls last;
end $function$;

CREATE OR REPLACE FUNCTION public.kc_media_suggest(p_post uuid, p_discipline text, p_category text, p_kind text, p_exclude uuid[] DEFAULT '{}'::uuid[], p_seed integer DEFAULT 0, p_limit integer DEFAULT 2)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE
AS $function$
  with post as (select post_date from marketing_posts where id = p_post),
  used as (
    select unnest(coalesce(m.media_item_ids, '{}') || coalesce(m.media_options, '{}')) id
    from marketing_posts m, post
    where m.id <> p_post and abs(m.post_date - post.post_date) <= 42
  ),
  scored as (
    select i.id, i.folder_path,
      (case when i.category = p_category then 4 when i.category in ('promo','event') then 1.5 else 0 end)
      + (case when i.kind = p_kind then 3 else 0 end)
      + (case when i.status = 'checked' and i.consent_ok then 4 else 0 end)
      + (case when i.taken_at is not null and i.taken_at < post.post_date
              and abs(extract(doy from i.taken_at) - extract(doy from post.post_date)) <= 10 then 2 else 0 end)
      + (case when i.folder_path ~* '(advert|marketing|award|eoy|highlight|best)' then 1.5 else 0 end)
      + (case when i.event_name is not null then 0.5 else 0 end)
      - (case when i.category is null then 2 else 0 end)
      - (case when i.path ~* '/used/' then 3 else 0 end)          -- already posted before
      + (('x' || substr(md5(i.id::text || p_seed::text), 1, 6))::bit(24)::int / 16777215.0) * 2 as score
    from media_items i, post
    where i.discipline = p_discipline
      and i.status <> 'binned'
      and not i.no_socials                                          -- 🚫 Not for socials: never suggested
      and not (i.status = 'checked' and not i.consent_ok)
      and i.path !~* '\.(avi|wmv|mpe?g|3gp|flv)$'                -- formats phones/browsers can't play
      and i.path !~* 'zoom'                                         -- lockdown Zoom recordings: never
      and not coalesce(i.is_duplicate, false) and not coalesce(i.missing, false)
      and not (i.id = any(coalesce(p_exclude, '{}')))
      and i.id not in (select id from used where id is not null)
  ),
  one_per_folder as (
    select id, score, row_number() over (partition by folder_path order by score desc) rn from scored
  )
  select id from one_per_folder where rn = 1 order by score desc limit p_limit
$function$;

CREATE OR REPLACE FUNCTION public.kc_post_look_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.look_status = 'approved' and (tg_op = 'INSERT' or old.look_status is distinct from 'approved') then
    if not kc_has_role(array['admin']) then
      raise exception 'Only an admin can approve a post''s look';
    end if;
    if not new.use_graphic then
      if coalesce(array_length(new.media_item_ids, 1), 0) = 0 then
        raise exception 'Choose the media first';
      end if;
      if exists (select 1 from media_items i where i.id = any(new.media_item_ids) and i.no_socials) then
        raise exception 'Can''t approve: some of the chosen media is marked Not for socials';
      end if;
      if exists (
        select 1 from unnest(new.media_item_ids) mid
        left join media_items i on i.id = mid
        where i.id is null or i.status <> 'checked' or not i.consent_ok
           or exists (select 1 from unnest(coalesce(i.student_ids, '{}')) sid
                      left join students s on s.id = sid
                      left join library_people p on p.id = sid
                      where (case when s.id is not null then s.media_restriction else p.media_consent end) is distinct from 'Yes')
      ) then
        raise exception 'Can''t approve: the chosen media hasn''t passed the consent check';
      end if;
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  if new.look_status <> 'approved' then new.approved_by := null; new.approved_at := null; end if;
  return new;
end $function$;
