-- 🕘 Grading time slots: which slot each student is in (e.g. '09:30'), set from CRM -> Grading list -> 🕘 Time slots
alter table public.grading_expressions add column if not exists time_slot text;
notify pgrst, 'reload schema';
select 'ok' as done;
