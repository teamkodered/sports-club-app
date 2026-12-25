-- ⏪ Then and now: who has trained longest, and possible old / recent pictures for them.
-- Two read-only functions, admins only. No table or record is changed.
create or replace function public.kc_then_now_list()
returns table (id uuid, first_name text, last_name text, date_of_birth date, joined_date date, rejoined_at date, consent text,
               discipline text, is_kr boolean, pictures int, first_picture date, last_picture date)
language sql stable security definer set search_path to 'public' as $$
  with tagged as (
    select sid, count(*)::int n, min(i.taken_at)::date a, max(i.taken_at)::date b
    from media_items i cross join lateral unnest(i.student_ids) sid
    where i.status <> 'binned' and not i.is_duplicate and not i.missing and not i.no_socials
    group by sid)
  select s.id, m.first_name, m.last_name, m.date_of_birth::date, m.joined_date::date, m.rejoined_at::date, s.media_restriction,
         s.discipline, coalesce(s.is_kr, false), coalesce(t.n, 0), t.a, t.b
  from students s join members m on m.id = s.member_id left join tagged t on t.sid = s.id
  where m.status = 'active' and s.archived_at is null and kc_has_role(array['admin'])
  order by m.joined_date nulls last, m.first_name
$$;

-- why: 0 = tagged as them, 1 = their name is in the file or folder, 2 = taken a day they won the belt,
-- 3 = club picture from that time (somebody has to look: they may not be in it)
create or replace function public.kc_then_now_media(p_student uuid, p_part text, p_offset int default 0, p_limit int default 24)
returns table (id uuid, path text, kind text, taken_at timestamptz, event_name text, student_ids uuid[], why int)
language sql stable security definer set search_path to 'public' as $$
  with st as (
    select s.id, m.joined_date::date j, lower(trim(m.first_name)) f, lower(trim(m.last_name)) l,
           s.discipline = 'KRBA' boxer, coalesce(s.is_kr, false) kr
    from students s join members m on m.id = s.member_id where s.id = p_student and kc_has_role(array['admin'])),
  win as (
    select st.*, case when p_part = 'then' then j - 30 else current_date - 450 end a,
           case when p_part = 'then' then least(j + 730, current_date - 180) else current_date end b,
           case when p_part = 'then' then coalesce(j + (current_date - j) / 2, current_date - 365) else null end mid
    from st),
  belts as (select distinct p.awarded_at::date d from points_log p where p.student_id = p_student and p.point_type = 'Class Champ'),
  c as (
    select i.id, i.path, i.kind, i.taken_at, i.event_name, i.student_ids, i.folder_path,
      case when i.student_ids @> array[p_student] then 0
           when length(win.f) > 1 and length(win.l) > 2 and (strpos(lower(i.path), win.f || ' ' || win.l) > 0 or strpos(lower(i.path), win.f || '_' || win.l) > 0) then 1
           when p_part = 'now' and i.taken_at::date in (select d from belts) then 2
           when i.kind = 'photo' and coalesce(i.face_count, 1) > 0 and (i.category in ('training', 'grading', 'event') or i.category = 'fight' and (win.boxer or win.kr))
                and (i.discipline is null or (i.discipline = 'KRBA') = win.boxer) and i.taken_at::date between win.a and win.b then 3 end why,
      win.mid
    from media_items i cross join win
    where i.status <> 'binned' and not i.is_duplicate and not i.missing and not i.no_socials),
  k as (
    select c.*, row_number() over (partition by why, folder_path, taken_at::date order by taken_at) rn
    from c where why is not null
      -- their own pictures: old half under Then, recent half under Now
      and (why > 1 or mid is null and taken_at >= current_date - 450 or mid is not null and taken_at::date <= mid))
  -- a few from each day first, so one big album doesn't fill the page
  select k.id, k.path, k.kind, k.taken_at, k.event_name, k.student_ids, k.why from k
  order by k.why, (k.rn - 1) / 3, case when p_part = 'then' then k.taken_at end, case when p_part <> 'then' then k.taken_at end desc, k.id
  offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 60)
$$;
revoke all on function public.kc_then_now_list() from public, anon;
revoke all on function public.kc_then_now_media(uuid, text, int, int) from public, anon;
grant execute on function public.kc_then_now_list() to authenticated;
grant execute on function public.kc_then_now_media(uuid, text, int, int) to authenticated;
