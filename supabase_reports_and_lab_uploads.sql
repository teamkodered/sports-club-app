-- 📊 Reports (Dec 2026): which report sections the athlete can see (coach decides; all coach-only to start)
alter table athlete_profiles add column if not exists report_share jsonb not null default '{}'::jsonb;

-- 🧪 athletes upload their own lab reports (PDF / photo) -- coach reads them into lab results
create table if not exists lab_uploads (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  file_path text not null,
  file_name text,
  mime text,
  note text,
  status text not null default 'new',          -- new | imported | dismissed
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists lab_uploads_student on lab_uploads(student_id, created_at desc);
alter table lab_uploads enable row level security;
drop policy if exists lab_uploads_own on lab_uploads;
create policy lab_uploads_own on lab_uploads for all
  using (student_id in (select kc_my_student_ids())) with check (student_id in (select kc_my_student_ids()));
drop policy if exists lab_uploads_staff on lab_uploads;
create policy lab_uploads_staff on lab_uploads for all using (kc_is_coach_staff()) with check (kc_is_coach_staff());

-- private storage for them: <student id>/<file>
insert into storage.buckets (id, name, public) values ('lab-reports', 'lab-reports', false) on conflict (id) do nothing;
drop policy if exists lab_reports_own on storage.objects;
create policy lab_reports_own on storage.objects for all
  using (bucket_id = 'lab-reports' and (storage.foldername(name))[1] in (select kc_my_student_ids()::text))
  with check (bucket_id = 'lab-reports' and (storage.foldername(name))[1] in (select kc_my_student_ids()::text));
drop policy if exists lab_reports_staff on storage.objects;
create policy lab_reports_staff on storage.objects for all
  using (bucket_id = 'lab-reports' and kc_is_coach_staff()) with check (bucket_id = 'lab-reports' and kc_is_coach_staff());
