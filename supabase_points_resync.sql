-- 🔄 Points totals = points history. Each student's saved totals (individual + house) are set to what
-- their points history adds up to; their house gets the same difference. Nothing in the history changes.
-- Also runs every night at 03:30, so a total can never drift for more than a day.
--
-- STEP 1 (preview -- changes nothing):   select * from public.kc_points_resync(false);
-- STEP 2 (apply):                         select * from public.kc_points_resync(true);

create or replace function public.kc_points_resync(p_apply boolean default false)
returns table (student text, house text, saved_individual int, history_individual int, saved_house int, history_house int)
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if p_apply and auth.uid() is not null and not public.kc_has_role(array['admin']) then raise exception 'Admins only'; end if;
  for r in
    select s.id, m.first_name || ' ' || m.last_name as nm, coalesce(h.name, s.house_name) as hn,
           coalesce(s.individual_points, 0)::int as si, coalesce(s.house_points, 0)::int as sh,
           coalesce(sum(p.points_awarded) filter (where coalesce(p.point_scope, 'both') <> 'house'), 0)::int as li,
           coalesce(sum(p.points_awarded) filter (where coalesce(p.point_scope, 'both') <> 'individual'), 0)::int as lh
    from students s join members m on m.id = s.member_id left join houses h on h.id = m.house_id
    left join points_log p on p.student_id = s.id
    group by s.id, m.first_name, m.last_name, h.name, s.house_name, s.individual_points, s.house_points
  loop
    continue when r.si = r.li and r.sh = r.lh;
    student := r.nm; house := r.hn; saved_individual := r.si; history_individual := r.li; saved_house := r.sh; history_house := r.lh;
    return next;
    if p_apply then
      update students set individual_points = r.li, house_points = r.lh where id = r.id;
      if r.hn is not null and r.lh <> r.sh then update houses set points = coalesce(points, 0) + (r.lh - r.sh) where name = r.hn; end if;
    end if;
  end loop;
end $$;
revoke all on function public.kc_points_resync(boolean) from public, anon;
grant execute on function public.kc_points_resync(boolean) to authenticated;

-- nightly at 03:30
select cron.unschedule('points-resync') where exists (select 1 from cron.job where jobname = 'points-resync');
select cron.schedule('points-resync', '30 3 * * *', $$ select count(*) from public.kc_points_resync(true) $$);

select * from public.kc_points_resync(false);   -- the preview
