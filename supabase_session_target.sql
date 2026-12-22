-- Attendance by weekly target (Dec 2026): session_target = sessions a week (null = use the timetable);
-- session_pairs = [[classIdA, classIdB], ...] either/or pairs -- at least one of each pair needed each week.
alter table athlete_profiles add column if not exists session_target numeric;
alter table athlete_profiles add column if not exists session_pairs jsonb;
