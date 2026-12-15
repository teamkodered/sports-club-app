-- 📄 Student progress reports: an admin builds a report (a snapshot of that student's attendance, grades,
-- points, awards… for a period) and sends a private link by email / text. The link shows ONLY that one
-- saved report, and stops working after 30 days. Safe to run more than once.
create table if not exists public.student_reports (
  token text primary key default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  student_id uuid not null references public.students(id) on delete cascade,
  period_from date, period_to date,
  data jsonb not null,                       -- the report as it was sent
  comment text,                              -- coach's comment
  created_by uuid, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  sent_email_to text, sent_email_at timestamptz, sent_text_at timestamptz,
  opened_at timestamptz, open_count int not null default 0
);
create index if not exists student_reports_student on public.student_reports (student_id, created_at desc);
alter table public.student_reports enable row level security;
drop policy if exists student_reports_admin on public.student_reports;
create policy student_reports_admin on public.student_reports for all
  using (public.kc_has_role(array['admin'])) with check (public.kc_has_role(array['admin']));

-- the private link: one report by its token (only while it hasn't run out); counts the opens
create or replace function public.kc_report_get(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r record;
begin
  select * into r from student_reports where token = p_token and expires_at > now();
  if not found then return null; end if;
  update student_reports set opened_at = coalesce(opened_at, now()), open_count = open_count + 1 where token = p_token;
  return r.data || jsonb_build_object('comment', r.comment, 'from', r.period_from, 'to', r.period_to, 'expires', r.expires_at);
end $$;
revoke all on function public.kc_report_get(text) from public;
grant execute on function public.kc_report_get(text) to anon, authenticated;

notify pgrst, 'reload schema';
select 'student reports ready' as done;
