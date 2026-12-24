-- Klass Champ: video notes (Dec 2026)
-- 1) 👁 / 🔒 on clip highlight notes. New notes start Coach only (false).
--    Older notes are left blank (NULL) so nothing they could already see disappears.
alter table public.fight_footage_markers add column if not exists visible_to_athlete boolean;
alter table public.fight_footage_markers alter column visible_to_athlete set default false;

-- athletes can read coach notes that are set to 👁 Athlete can view
drop policy if exists "athletes read visible markers" on public.fight_footage_markers;
create policy "athletes read visible markers" on public.fight_footage_markers
  for select to authenticated using (visible_to_athlete is true);

-- 2) 📝 general notes for a whole video (not tied to a moment)
-- (ids take the same type as fight_footage.id / cctv_clips.id, whatever those are)
do $$
declare ft text; ct text; mt text;
begin
  select format_type(atttypid, atttypmod) into ft from pg_attribute where attrelid = 'public.fight_footage'::regclass and attname = 'id';
  select format_type(atttypid, atttypmod) into ct from pg_attribute where attrelid = 'public.cctv_clips'::regclass and attname = 'id';
  select format_type(atttypid, atttypmod) into mt from pg_attribute where attrelid = 'public.members'::regclass and attname = 'id';
  execute format($f$
    create table if not exists public.video_notes (
      id uuid primary key default gen_random_uuid(),
      footage_id %s references public.fight_footage(id) on delete cascade,
      cctv_clip_id %s references public.cctv_clips(id) on delete cascade,
      note_text text not null,
      created_by %s,
      visible_to_athlete boolean not null default false,
      created_at timestamptz not null default now(),
      check (footage_id is not null or cctv_clip_id is not null)
    )$f$, ft, ct, mt);
end $$;
create index if not exists video_notes_footage on public.video_notes(footage_id);
create index if not exists video_notes_clip on public.video_notes(cctv_clip_id);
alter table public.video_notes enable row level security;

drop policy if exists "staff all video notes" on public.video_notes;
create policy "staff all video notes" on public.video_notes
  for all to authenticated using (kc_is_any_staff()) with check (kc_is_any_staff());

drop policy if exists "read shared or own video notes" on public.video_notes;
create policy "read shared or own video notes" on public.video_notes
  for select to authenticated using (visible_to_athlete
    or created_by in (select id from public.members where auth_id = auth.uid()));

drop policy if exists "add own video notes" on public.video_notes;
create policy "add own video notes" on public.video_notes
  for insert to authenticated with check (true);

drop policy if exists "delete own video notes" on public.video_notes;
create policy "delete own video notes" on public.video_notes
  for delete to authenticated using (created_by in (select id from public.members where auth_id = auth.uid()));
