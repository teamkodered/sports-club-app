CREATE OR REPLACE FUNCTION public.public_f2f_tasks(p_from date, p_to date)
 RETURNS TABLE(student_id uuid, display_name text, house_name text, physical bigint, technical bigint, tactical bigint, mentality bigint, foundation bigint, days_logged bigint, questions bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with kr as (
    select s.id, s.house_name,
           trim(coalesce(m.first_name, '') || ' ' || coalesce(upper(left(m.last_name, 1)) || '.', '')) as display_name
    from students s join members m on m.id = s.member_id
    where (s.is_kr is true or s.discipline = 'KRBA' or coalesce((to_jsonb(s) ->> 'app_access')::boolean, false))
      and coalesce(m.status, 'active') not in ('stopped', 'not_started')
  ),
  ap as (select a.student_id, a.pdp_notes::jsonb as notes, a.pdp_done::jsonb as done from athlete_profiles a),
  ment(k, label) as (values ('meditation','Meditation'),('visualisation','Visualisation'),('chess','Play chess'),('reading','Reading'),
    ('gaming','Gaming (combat)'),('eyeTracking','Eye tracking drills'),('coldWater','Cold water training'),('activeRecovery','Active recovery day'),
    ('gratitude','Self gratitude'),('alterEgo','Alter Ego'),('coachability','Coachability')),
  well(k, label) as (values ('sleep','Sleep'),('nutrition','Nutrition'),('hydration','Hydration'),('outdoors','Outdoors'),('talk','Talk'),
    ('screenFree','Screen free'),('journal','Journal'),('creative','Creative task'),('productivity','Productivity')),
  bw(k, label) as (values ('circuit','Fixed load circuit'),('compounds','Compounds'),('isometrics','Isometrics'),('abs','Abs circuit')),
  d as (
    select f.*,
      coalesce(ap.notes -> '__focus' -> to_char(f.session_date, 'YYYY-MM'), '{}'::jsonb) as qf,   -- question focus: section -> label
      coalesce(ap.done -> '__focus__' -> to_char(f.session_date, 'YYYY-MM'), '{}'::jsonb) as pf, -- PDP focus: area -> key
      coalesce(ap.done, '{}'::jsonb) as pdone
    from fit2fight_sessions f left join ap on ap.student_id = f.student_id
    where f.session_date >= p_from and f.session_date <= p_to
  ),
  per_day as (
    select d.student_id, d.session_date,
      -- 🎯 focus question logged that day, per area
      -- Physical is always on: every physical entry with a real result counts (running, watt bike, bodyweight,
      -- stretch flows, SnC, other session), up to 2 a day -- same as the app's points
      least(2, (select count(*) from jsonb_array_elements(
          public.f2f_league_arr(d.running::jsonb) || public.f2f_league_arr(d.watt_bike::jsonb) || public.f2f_league_arr(d.bodyweight::jsonb)
          || public.f2f_league_arr(d.stretch_flows::jsonb) || public.f2f_league_arr(d.snc::jsonb)) e where public.f2f_phys_has(e))
        + (case when d.other_session is not null and d.other_session::text not in ('', '""', 'null', '{}', '[]') then 1 else 0 end)) as q_phys,
      -- 🎯 focus question entries that day, matching the app's points: Technical / Tactical / Mentality up to 3 a day,
      -- only the chosen option once one is set (e.g. Counter Punching -> Check hook)
      least(3, case when d.qf ? 'technique' then (select count(*) from jsonb_array_elements(public.f2f_league_arr(d.techniques::jsonb)) t
          where (not coalesce((t ->> 'quickLogged')::boolean, false) or btrim(coalesce(t ->> 'note', '')) <> '') and lower(btrim(d.qf ->> 'technique')) in (lower(btrim(t ->> 'category')), lower(btrim(t ->> 'style')), lower(btrim(t ->> 'type')))
            and (not d.qf ? 'technique__sub' or lower(btrim(t ->> 'technique')) = lower(btrim(d.qf ->> 'technique__sub')))) else 0 end) as q_tech,
      least(3, case when not d.qf ? 'tactical' then 0
        when lower(btrim(d.qf ->> 'tactical')) = 'video analysis' then (select count(*) from jsonb_array_elements(public.f2f_league_arr(d.mentality_log::jsonb -> 'videoAnalysis' -> 'entries')) e
          where (not coalesce((e ->> 'quickLogged')::boolean, false) or btrim(coalesce(e ->> 'note', '')) <> '') and (not d.qf ? 'tactical__sub' or lower(btrim(d.qf ->> 'tactical__sub')) in (lower(btrim(e ->> 'type')), lower(btrim(e ->> 'item')))))
        else (select count(*) from jsonb_array_elements(public.f2f_league_arr(d.tactical::jsonb)) t
          where (not coalesce((t ->> 'quickLogged')::boolean, false) or btrim(coalesce(t ->> 'note', '')) <> '') and lower(btrim(t ->> 'category')) = lower(btrim(d.qf ->> 'tactical'))
            and (not d.qf ? 'tactical__sub' or lower(btrim(t ->> 'item')) = lower(btrim(d.qf ->> 'tactical__sub')))) end) as q_tact,
      least(3, coalesce((select case
          when jsonb_typeof(x.v -> 'entries') = 'array' then (select count(*) from jsonb_array_elements(x.v -> 'entries') e
            where (not coalesce((e ->> 'quickLogged')::boolean, false) or btrim(coalesce(e ->> 'note', '')) <> '') and (not d.qf ? 'mentality__sub' or lower(btrim(d.qf ->> 'mentality__sub')) in (lower(btrim(e ->> 'category')), lower(btrim(e ->> 'type')), lower(btrim(e ->> 'item')))
              or exists (select 1 from public.f2f_mentality_types mt where mt.k = ment.k and lower(mt.cat) = lower(btrim(d.qf ->> 'mentality__sub')) and lower(mt.typ) = lower(btrim(coalesce(e ->> 'type', e ->> 'item'))))))
          when (x.v ->> 'count') ~ '^[0-9]+(\.[0-9]+)?$' then greatest(0, ceil((x.v ->> 'count')::numeric)::int - coalesce(nullif(x.v ->> 'quick', '')::int, 0))
          when ment.k = 'coachability' and jsonb_typeof(x.v) = 'object' and (select count(*) from jsonb_each(x.v) c where jsonb_typeof(c.value) = 'boolean') >= 10 then 1
          else 0 end
        from ment join lateral (select d.mentality_log::jsonb -> ment.k as v) x on true
        where d.qf ? 'mentality' and lower(ment.label) = lower(btrim(d.qf ->> 'mentality')) and x.v is not null limit 1), 0)) as q_ment,
      -- Foundation is always on: every question done that day counts once (same as its points)
      (select count(*) from well join lateral (select d.wellbeing::jsonb -> well.k as v) x on true
          where jsonb_typeof(x.v) = 'object' and coalesce((x.v ->> 'unconfirmed')::boolean, false) = false and coalesce((x.v ->> 'quickLogged')::boolean, false) = false
            and exists (select 1 from jsonb_each_text(x.v) y where y.key not in ('source', 'wearable_id', 'privateJournal', 'targetPreset', 'unconfirmed')
                        and y.value is not null and y.value not in ('', '0', 'false', '[]', '{}'))) as q_well,
      -- 🎯 PDP focus action ticked done that day, per area
      (case when d.pf ? 'physical'   and d.pdone -> (d.pf ->> 'physical')   ? d.session_date::text then 1 else 0 end) as p_phys,
      (case when d.pf ? 'tech'       and d.pdone -> (d.pf ->> 'tech')       ? d.session_date::text then 1 else 0 end) as p_tech,
      (case when d.pf ? 'tact'       and d.pdone -> (d.pf ->> 'tact')       ? d.session_date::text then 1 else 0 end) as p_tact,
      (case when d.pf ? 'psychology' and d.pdone -> (d.pf ->> 'psychology') ? d.session_date::text then 1 else 0 end) as p_ment,
      -- tests: +1 per test group done that day
      (select count(distinct case
            when t.key ilike '%jump%' then 'jumps'
            when t.key ilike 'bleep%' or t.key ilike 'vo2%' then 'bleep'
            when t.key ilike '%grip%' or t.key ilike '%pinch%' then 'grip'
            when t.key in ('Bench Press', 'Shoulder Press', 'Deadlift', 'Squat') then 'maxlifts'
            when t.key ilike 'watt bike%' then 'wattbike'
            when t.key ilike 'fixed load%' then 'fixedload'
            when t.key ilike '%(range)%' then 'stretches'
            when t.key ilike '%time trial%' or t.key ilike '%m sprint%' then 'timedrun'
            when t.key ilike 'hrr%' or t.key ilike 'heart rate recovery%' then 'hrr'
            else 'other:' || t.key end)
         from jsonb_each_text(case when jsonb_typeof(d.test::jsonb) = 'object' then d.test::jsonb else '{}'::jsonb end) t
         where t.value is not null and btrim(t.value) not in ('', 'null')) as q_tests
    from d
  ),
  note_days as (
    select n.student_id, count(distinct date(coalesce(n.logged_at, n.created_at))) as days
    from athlete_notes_log n
    where coalesce(n.author_role, 'athlete') <> 'coach'
      and date(coalesce(n.logged_at, n.created_at)) between p_from and p_to
    group by n.student_id
  ),
  f2f as (
    select student_id, count(*) as days_logged,
      sum(q_phys + p_phys) as physical, sum(q_tech + p_tech) as technical, sum(q_tact + p_tact) as tactical,
      sum(q_ment + p_ment) as mentality, sum(q_well) as foundation,
      sum(q_phys + q_tech + q_tact + q_ment + q_well + q_tests) as questions
    from per_day group by student_id
  )
  select kr.id, kr.display_name, kr.house_name,
         coalesce(f2f.physical, 0), coalesce(f2f.technical, 0), coalesce(f2f.tactical, 0),
         coalesce(f2f.mentality, 0), coalesce(f2f.foundation, 0), coalesce(f2f.days_logged, 0),
         coalesce(f2f.questions, 0) + coalesce(nd.days, 0)
  from kr
  left join f2f on f2f.student_id = kr.id
  left join note_days nd on nd.student_id = kr.id
$function$
