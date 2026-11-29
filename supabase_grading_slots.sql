-- 🕘 Grading time slots: which slot each student is in (e.g. '09:30'), and when their confirmation message was sent
alter table public.grading_expressions add column if not exists time_slot text;
alter table public.grading_expressions add column if not exists slot_messaged_at timestamptz;
notify pgrst, 'reload schema';
select 'ok' as done;
