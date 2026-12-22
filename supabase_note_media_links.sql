-- 🎬 Videos linked to notes (Dec 2026): [{ id: fight_footage.id, title }]
alter table opponent_notes add column if not exists media_links jsonb;
alter table athlete_notes_log add column if not exists media_links jsonb;
