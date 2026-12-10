-- Hide someone from every league board (e.g. a coach who has KR + KRBA on their profile for the full app view)
alter table public.students add column if not exists league_hidden boolean not null default false;

create or replace function public.public_league_hidden()
returns table(student_id uuid) language sql stable security definer set search_path to 'public' as $$
  select id from students where league_hidden
$$;
grant execute on function public.public_league_hidden() to anon, authenticated;

create or replace function public.public_notes_leaderboard()
 returns table(first_name text, last_name text, notes_count bigint) language plpgsql security definer as $function$
begin
  return query
  select m.first_name, m.last_name, count(n.id)
  from athlete_notes_log n
  join students st on st.id = n.student_id
  join members m on m.id = st.member_id
  where m.status = 'active' and not st.league_hidden
  group by m.first_name, m.last_name
  having count(n.id) > 0;
end;
$function$;

create or replace function public.public_notes_period(p_from date, p_to date)
 returns table(display_name text, notes_count bigint) language sql stable security definer set search_path to 'public' as $function$
  select trim(coalesce(m.first_name, '') || ' ' || coalesce(upper(left(m.last_name, 1)) || '.', '')), count(*)
  from athlete_notes_log n
  join students s on s.id = n.student_id
  join members m on m.id = s.member_id
  where coalesce(n.author_role, 'athlete') <> 'coach' and not s.league_hidden
    and date(coalesce(n.logged_at, n.created_at)) between p_from and p_to
  group by m.first_name, m.last_name
$function$;

-- Duane: KR + KRBA (via Discipline codes) for the full app view, kept off the leagues
update public.students set is_kr = true, discipline_codes = 'KRBA', league_hidden = true where id = 'b1c77213-c29e-4e47-b88a-79e398ec29cb';
