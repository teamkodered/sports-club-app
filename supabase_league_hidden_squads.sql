-- People kept off the leagues are also left out of awards nominations
create or replace function public.kc_awards_vote_options(p_category uuid)
 returns table(student_id uuid, name text) language sql stable security definer set search_path to 'public' as $function$
  select s.id, trim(m.first_name || ' ' || m.last_name)
  from awards_categories c
  join students s on (c.squad = 'KR' and s.is_kr) or (c.squad = 'KRBA' and s.discipline = 'KRBA')
  join members m on m.id = s.member_id
  where c.id = p_category and c.vote and not s.league_hidden
    and coalesce(m.status, 'active') = 'active'
    and m.auth_id is distinct from auth.uid()
  order by 2
$function$;

-- ...and out of the team work-rate average
create or replace function public.team_workrate_daily(p_from date)
 returns table(day date, avg_pct numeric, athletes integer) language sql stable security definer set search_path to 'public' as $function$
  with w as (
    select ww.student_id, (ww.start_time at time zone 'Europe/London')::date as day, ww.avg_heart_rate::numeric as hr
    from wearable_workouts ww where ww.start_time >= p_from and ww.avg_heart_rate is not null
    union all
    select h.student_id, h.session_date, h.avg_hr::numeric from hr_sessions h where h.session_date >= p_from and h.avg_hr is not null
  ), p as (
    select w.student_id, w.day,
           avg(w.hr * 100.0 / coalesce(greatest(150, 220 - extract(year from age(m.date_of_birth))::int), 190)) as pct
    from w join students s on s.id = w.student_id join members m on m.id = s.member_id
    where (s.is_kr or s.discipline = 'KRBA') and not s.league_hidden
    group by w.student_id, w.day
  )
  select day, round(avg(pct), 1), count(*)::int from p group by day order by day
$function$;
