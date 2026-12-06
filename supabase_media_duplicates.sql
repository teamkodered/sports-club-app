-- ════════════════════════════════════════════════════════════════════════
-- MEDIA LIBRARY: DUPLICATES REPORT
-- Dropbox gives every file a fingerprint (content_hash). Files with the same fingerprint are
-- identical copies, whatever their name or folder.
-- • media_items.content_hash / is_duplicate / dup_keeper_id
-- • kc_media_mark_duplicates(): in each set of copies, picks ONE to keep and marks
--   the rest as duplicates. Tags on any copy are merged onto the kept one.
--   (keeps the best-named copy: not in a "copy / backup / old / (1)" folder, shortest path)
-- • The library then shows each photo/video once. NOTHING in Dropbox is changed or deleted --
--   the report is for you to tidy Dropbox yourself.
-- • Resets indexing once so the next "Index now" fetches the fingerprints for files already found.
-- Safe to run again.
-- ════════════════════════════════════════════════════════════════════════

alter table public.media_items add column if not exists content_hash text;
alter table public.media_items add column if not exists is_duplicate boolean not null default false;
alter table public.media_items add column if not exists dup_keeper_id uuid references public.media_items(id) on delete set null;
create index if not exists media_items_hash_idx on public.media_items (content_hash) where content_hash is not null;
create index if not exists media_items_dup_idx on public.media_items (is_duplicate);

-- re-walk every included folder once so existing rows get their fingerprint
update public.media_folders set cursor = null, done = false where included and cursor is not null
  and exists (select 1 from public.media_items where content_hash is null limit 1);

create or replace function public.kc_media_mark_duplicates()
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not (public.kc_has_role(array['admin']) or coalesce(auth.role(), '') = 'service_role') then
    raise exception 'Admins only';
  end if;

  -- 1. choose a keeper per set of identical files
  with ranked as (
    select id, content_hash,
      row_number() over (partition by content_hash order by
        (status = 'binned') asc,
        (path ~* '(copy|backup|duplicate|\mold\M|\(\d+\)|conflicted|camera uploads)') asc,
        length(path) asc,
        created_at asc) as rn,
      count(*) over (partition by content_hash) as copies
    from media_items
    where content_hash is not null and not missing
  ), keepers as (
    select content_hash, id as keeper_id from ranked where rn = 1 and copies > 1
  )
  update media_items m set
    is_duplicate = (m.id <> k.keeper_id),
    dup_keeper_id = case when m.id <> k.keeper_id then k.keeper_id end
  from keepers k
  where m.content_hash = k.content_hash and not m.missing;

  -- files that are no longer part of a set
  update media_items m set is_duplicate = false, dup_keeper_id = null
  where (m.is_duplicate or m.dup_keeper_id is not null)
    and (m.content_hash is null or m.missing or not exists (
      select 1 from media_items o where o.content_hash = m.content_hash and o.id <> m.id and not o.missing));

  -- 2. merge tags from copies onto the keeper (never loses a tag; consent is re-checked by the trigger)
  update media_items k set
    student_ids = array(select distinct u from unnest(k.student_ids || sub.ids) u),
    no_one_identifiable = case when coalesce(array_length(k.student_ids || sub.ids, 1), 0) > 0 then false else k.no_one_identifiable or sub.any_noone end,
    status = case when k.status = 'unchecked' then 'checked' else k.status end,
    checked_at = coalesce(k.checked_at, sub.last_checked)
  from (
    select d.dup_keeper_id as kid,
      coalesce(array_agg(distinct x) filter (where x is not null), '{}') as ids,
      bool_or(d.no_one_identifiable) as any_noone,
      max(d.checked_at) as last_checked
    from media_items d
    left join lateral unnest(d.student_ids) x on true
    where d.is_duplicate and d.status = 'checked'
    group by d.dup_keeper_id
  ) sub
  where k.id = sub.kid
    and (k.status = 'unchecked' or not (k.student_ids @> sub.ids));

  select count(*) into n from media_items where is_duplicate;
  return n;
end $$;
revoke all on function public.kc_media_mark_duplicates() from public, anon;
grant execute on function public.kc_media_mark_duplicates() to authenticated, service_role;

-- The report: one row per set of copies (admin only)
create or replace function public.kc_media_duplicate_report()
returns table (content_hash text, copies int, file_size bigint, kind text, keep_path text, other_paths text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.kc_has_role(array['admin']) then raise exception 'Admins only'; end if;
  return query
  select k.content_hash, (count(d.id) + 1)::int, k.size, k.kind, k.path, array_agg(d.path order by d.path)
  from media_items k
  join media_items d on d.dup_keeper_id = k.id and d.is_duplicate and not d.missing
  where not k.is_duplicate and not k.missing
  group by k.id
  order by coalesce(k.size, 0) * count(d.id) desc;
end $$;
revoke all on function public.kc_media_duplicate_report() from public, anon;
grant execute on function public.kc_media_duplicate_report() to authenticated;

-- Check: should list the three new columns
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'media_items' and column_name in ('content_hash', 'is_duplicate', 'dup_keeper_id');
