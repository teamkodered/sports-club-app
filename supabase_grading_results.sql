-- 🥋 GRADING RESULTS: mark a grading done -- pass / refer / fail per student, belts updated, history kept
alter table public.grading_expressions add column if not exists result text;            -- pass | refer | fail
alter table public.grading_expressions add column if not exists result_note text;
alter table public.grading_expressions add column if not exists completed_at timestamptz; -- set on PASS (refer / fail stay open)
alter table public.grading_expressions add column if not exists completed_by text;

create table if not exists public.grading_history (
  id uuid primary key default gen_random_uuid(),
  student_id uuid, request_id uuid,
  grading_date date, from_belt text, to_belt text,
  result text not null, note text, recorded_by text, created_at timestamptz default now()
);
create index if not exists grading_history_student on public.grading_history (student_id, grading_date desc);
alter table public.grading_history enable row level security;
drop policy if exists grading_history_staff on public.grading_history;
create policy grading_history_staff on public.grading_history for all
  using (exists (select 1 from members where auth_id = (select auth.uid()) and role in ('admin', 'captain', 'coach', 'head_coach')))
  with check (exists (select 1 from members where auth_id = (select auth.uid()) and role = 'admin'));
notify pgrst, 'reload schema';
select 'ok' as done;
