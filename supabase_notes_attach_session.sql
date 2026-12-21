-- Notes attached to a training session (Dec 2026): a note in the athlete's Notes can be linked to one
-- session (date + class). Shows on the Sessions calendar popup and highlights that session's footage.
alter table athlete_notes_log add column if not exists session_date date;
alter table athlete_notes_log add column if not exists class_id uuid;
alter table athlete_notes_log add column if not exists session_label text;
create index if not exists athlete_notes_log_session_idx on athlete_notes_log (student_id, session_date);
