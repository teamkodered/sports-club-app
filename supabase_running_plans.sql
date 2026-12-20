-- 🏃 Running plans (Dec 2026): the athlete's current plan, which runs are done
alter table athlete_profiles add column if not exists run_plan jsonb;

-- add a bout date for an athlete (athlete or coach) -- puts it on the calendar if it isn't there already
create or replace function kc_add_my_bout(p_student uuid, p_date date, p_title text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare fid uuid;
begin
  if not (p_student in (select kc_my_student_ids()) or kc_is_coach_staff()) then raise exception 'not allowed'; end if;
  -- already on the calendar for this athlete that day?
  select f.id into fid from fixtures f join fixture_athletes fa on fa.fixture_id = f.id
   where fa.student_id = p_student and p_date between f.date and coalesce(f.end_date, f.date) limit 1;
  if fid is not null then return fid; end if;
  -- an event that day (e.g. a show) -- add them to it
  select id into fid from fixtures where date = p_date and coalesce(nullif(p_title, ''), 'Bout') ilike '%' || coalesce(title, '') || '%' limit 1;
  if fid is null then
    insert into fixtures (date, title, status, notes) values (p_date, coalesce(nullif(p_title, ''), 'Bout'), 'scheduled', 'Added from a running plan')
    returning id into fid;
  end if;
  insert into fixture_athletes (fixture_id, student_id) values (fid, p_student) on conflict do nothing;
  return fid;
end $$;
grant execute on function kc_add_my_bout(uuid, date, text) to authenticated;
