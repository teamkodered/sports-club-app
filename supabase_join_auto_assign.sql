-- 🆕 WHEN SOMEONE JOINS (status becomes active, however it happens), fill in what's still blank:
--   grade  -> PKA 'Ungraded', KRBA the first KRBA level ('Beginner')
--   house  -> the house with the fewest active members across the club
--   class  -> the class of their intro session (from their enquiry), if they're not in a class yet
-- Anything already set (a returning student's grade, a house picked in the pop-up) is left alone.
create or replace function public.kc_join_auto_assign() returns trigger language plpgsql security definer set search_path = public as $$
declare st record; h uuid; lvl text; cls uuid;
begin
  if new.status <> 'active' or coalesce(old.status, '') = 'active' then return null; end if;
  select * into st from students where member_id = new.id limit 1;
  -- house: fewest active members across the club
  if new.house_id is null then
    select hh.id into h from houses hh
      left join members m on m.house_id = hh.id and m.status = 'active'
      group by hh.id order by count(m.id), hh.name limit 1;
    if h is not null then update members set house_id = h where id = new.id; end if;
  end if;
  if st is null then return null; end if;
  -- grade
  if coalesce(st.discipline, 'PKA') = 'KRBA' then
    if coalesce(st.krba_level, '') = '' then
      select coalesce((select value->>0 from settings where key = 'krba_levels' and jsonb_typeof(value) = 'array'), 'Beginner') into lvl;
      update students set krba_level = lvl where id = st.id;
    end if;
  elsif coalesce(st.pka_belt, '') = '' then
    update students set pka_belt = 'Ungraded' where id = st.id;
  end if;
  -- class: their intro session's class, if they aren't in a class yet
  if not exists (select 1 from student_class_assignments a where a.student_id = st.id and (a.end_date is null or a.end_date >= current_date)) then
    select e.intro_class_id into cls from enquiries e where e.linked_member_id = new.id and e.intro_class_id is not null order by e.updated_at desc nulls last limit 1;
    if cls is not null then
      insert into student_class_assignments (student_id, class_id, start_date) values (st.id, cls, current_date);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists kc_join_auto_assign on public.members;
create trigger kc_join_auto_assign after update of status on public.members
  for each row execute function public.kc_join_auto_assign();
select 'ok' as done;
