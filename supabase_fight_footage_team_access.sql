-- Media "Who can see this?": two more choices -- KRK (KR kickboxers: KR group, not boxers) and KRBA (boxers)
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'fight_footage'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ilike '%access_mode%'
  loop execute format('alter table fight_footage drop constraint %I', c); end loop;
end $$;
alter table fight_footage add constraint fight_footage_access_mode_check
  check (access_mode in ('coach_only', 'featured', 'select_athletes', 'all', 'team_kr', 'team_krba'));

drop policy if exists fight_footage_athlete_read on fight_footage;
create policy fight_footage_athlete_read on fight_footage for select
  using (
    coalesce(published, false) and (
      access_mode = 'all'
      or (access_mode = 'team_kr' and exists (
        select 1 from students s join members m on m.id = s.member_id
        where m.auth_id = auth.uid() and s.is_kr and coalesce(s.discipline, '') <> 'KRBA'))
      or (access_mode = 'team_krba' and exists (
        select 1 from students s join members m on m.id = s.member_id
        where m.auth_id = auth.uid() and s.discipline = 'KRBA'))
      or (access_mode = 'select_athletes' and exists (
        select 1 from fight_footage_athletes ffa
        join students s on s.id = ffa.student_id
        join members m on m.id = s.member_id
        where ffa.footage_id = fight_footage.id and m.auth_id = auth.uid()
      ))
      or (access_mode = 'featured' and exists (
        select 1 from fight_footage_featured fff
        join students s on s.id = fff.student_id
        join members m on m.id = s.member_id
        where fff.footage_id = fight_footage.id and m.auth_id = auth.uid()
      ))
    )
  );
notify pgrst, 'reload schema';

select access_mode, count(*) from fight_footage group by 1 order by 1;
