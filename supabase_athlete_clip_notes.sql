-- Athletes' own notes on their CCTV session clips (Dec 2026).
-- Athletes can add, edit and delete THEIR OWN notes / colour highlights on CCTV clips (📍 in the
-- athlete app). They only see their own; coaches keep seeing everything (existing staff rules).
-- Adds policies only -- nothing existing changes.
-- (Doesn't switch security rules on or off -- if they're off for this table, these simply wait unused.)

drop policy if exists ffm_athlete_own_read on public.fight_footage_markers;
create policy ffm_athlete_own_read on public.fight_footage_markers for select
  using (created_by in (select id from public.members where auth_id = auth.uid()));

drop policy if exists ffm_athlete_own_insert on public.fight_footage_markers;
create policy ffm_athlete_own_insert on public.fight_footage_markers for insert
  with check (cctv_clip_id is not null and footage_id is null
              and created_by in (select id from public.members where auth_id = auth.uid()));

drop policy if exists ffm_athlete_own_update on public.fight_footage_markers;
create policy ffm_athlete_own_update on public.fight_footage_markers for update
  using (created_by in (select id from public.members where auth_id = auth.uid()))
  with check (created_by in (select id from public.members where auth_id = auth.uid()));

drop policy if exists ffm_athlete_own_delete on public.fight_footage_markers;
create policy ffm_athlete_own_delete on public.fight_footage_markers for delete
  using (created_by in (select id from public.members where auth_id = auth.uid()));

notify pgrst, 'reload schema';

-- check lines: are the table's security rules on, and its policies
select relrowsecurity as rules_on from pg_class where relname = 'fight_footage_markers';
select policyname, cmd from pg_policies where tablename = 'fight_footage_markers' order by 1;
