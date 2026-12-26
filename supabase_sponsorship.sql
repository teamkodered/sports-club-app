-- 🤝 Sponsorship plans (admins only). A new table and a new private store; nothing existing is changed.
create table if not exists sponsorship_files (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid(),
  area text not null check (area in ('ATHLETE', 'KR', 'KRBA', 'CENTRE')),
  student_id uuid references students(id) on delete set null,       -- set for ATHLETE
  title text not null,
  note text,
  path text not null unique,
  size bigint,
  hidden boolean not null default false                             -- taken off the list, but kept
);
alter table sponsorship_files enable row level security;
revoke all on sponsorship_files from anon;
grant select, insert, update on sponsorship_files to authenticated;
revoke delete, truncate on sponsorship_files from authenticated;
drop policy if exists sponsorship_files_admin on sponsorship_files;
create policy sponsorship_files_admin on sponsorship_files for all to authenticated
  using (kc_has_role(array['admin'])) with check (kc_has_role(array['admin']));

insert into storage.buckets (id, name, public, file_size_limit) values ('sponsorship', 'sponsorship', false, 52428800) on conflict (id) do nothing;
drop policy if exists "sponsorship: admin read" on storage.objects;
create policy "sponsorship: admin read" on storage.objects for select to authenticated using (bucket_id = 'sponsorship' and kc_has_role(array['admin']));
drop policy if exists "sponsorship: admin upload" on storage.objects;
create policy "sponsorship: admin upload" on storage.objects for insert to authenticated with check (bucket_id = 'sponsorship' and kc_has_role(array['admin']));
