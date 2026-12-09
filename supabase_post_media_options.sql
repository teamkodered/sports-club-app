-- 📅 Calendar posts: 3 media options per post (2 from the Library + a branded graphic),
-- admin picks one, and a post's look can only be approved when its media passes the consent check.
-- Adds columns/functions only: no existing data is changed by this file.

alter table public.marketing_posts
  add column if not exists media_options uuid[],          -- suggested Library files
  add column if not exists media_item_ids uuid[],         -- the one(s) chosen
  add column if not exists use_graphic boolean not null default false,  -- chose the branded graphic
  add column if not exists look_status text not null default 'options',
  add column if not exists approved_by uuid,
  add column if not exists approved_at timestamptz;

do $$ begin
  alter table public.marketing_posts add constraint marketing_posts_look_status_chk
    check (look_status in ('options','chosen','approved'));
exception when duplicate_object then null; end $$;

-- Suggest Library files for a post. Ranking: right brand, right type, right kind (photo/video),
-- already consent-checked, "on this day" in earlier years, curated folders; never binned, spare
-- copies, missing files, files that failed the consent check, or files used on posts within 6 weeks.
-- p_seed shuffles near-equal picks so 🔄 gives fresh options. One pick per folder, for variety.
create or replace function public.kc_media_suggest(
  p_post uuid, p_discipline text, p_category text, p_kind text,
  p_exclude uuid[] default '{}', p_seed int default 0, p_limit int default 2)
returns setof uuid
language sql stable security invoker as $$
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
$$;

-- The check: a post's look can only be approved by an admin, and only if it uses the branded
-- graphic or every chosen Library file is consent-checked and everyone tagged has consent = Yes now.
create or replace function public.kc_post_look_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.look_status = 'approved' and (tg_op = 'INSERT' or old.look_status is distinct from 'approved') then
    if not kc_has_role(array['admin']) then
      raise exception 'Only an admin can approve a post''s look';
    end if;
    if not new.use_graphic then
      if coalesce(array_length(new.media_item_ids, 1), 0) = 0 then
        raise exception 'Choose the media first';
      end if;
      if exists (
        select 1 from unnest(new.media_item_ids) mid
        left join media_items i on i.id = mid
        where i.id is null or i.status <> 'checked' or not i.consent_ok
           or exists (select 1 from unnest(coalesce(i.student_ids, '{}')) sid
                      left join students s on s.id = sid
                      where coalesce(s.media_restriction, '') <> 'Yes')
      ) then
        raise exception 'Can''t approve: the chosen media hasn''t passed the consent check';
      end if;
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  if new.look_status <> 'approved' then new.approved_by := null; new.approved_at := null; end if;
  return new;
end $$;

drop trigger if exists kc_post_look_check on public.marketing_posts;
create trigger kc_post_look_check before insert or update on public.marketing_posts
  for each row execute function public.kc_post_look_check();

-- Check line
select count(*) posts,
       count(*) filter (where coalesce(array_length(media_options, 1), 0) > 0) with_options,
       count(*) filter (where look_status = 'approved') approved
from public.marketing_posts;
