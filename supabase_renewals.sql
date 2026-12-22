-- 🔁 RENEWALS (licences / membership / medical) -- dates + reminders + payment received. Safe to run again.
--  • renewal_types: the kinds of renewal and how the next due date works. KRBA ones are ON; PKA licence and
--    Kode Red tournament licence are set up but OFF (switch on in Settings when ready).
--      anniversary = anniversary of joining · january = 1 January each year · last_date = 12 months from the last one (date put in by admin)
--  • student_renewals: one row per student per type -- next due date, last renewed, payment received, collected early.
--  • kc_renewals_seed(): adds a row for every active student a switched-on type applies to (admin only).
create table if not exists public.renewal_types (
  key text primary key,
  label text not null,
  grp text not null check (grp in ('PKA', 'KRBA', 'KR')),
  rule text not null check (rule in ('anniversary', 'january', 'last_date')),
  remind_days int not null default 30,
  active boolean not null default false,
  sort int not null default 0
);
insert into public.renewal_types (key, label, grp, rule, active, sort) values
  ('krba_membership', 'KRBA membership', 'KRBA', 'anniversary', true, 1),
  ('krba_medical', 'KRBA medical', 'KRBA', 'last_date', true, 2),
  ('pka_licence', 'PKA licence', 'PKA', 'anniversary', false, 3),
  ('kr_tournament', 'Kode Red tournament licence', 'KR', 'january', false, 4)
on conflict (key) do nothing;
alter table public.renewal_types enable row level security;
drop policy if exists renewal_types_read on public.renewal_types;
create policy renewal_types_read on public.renewal_types for select using (auth.uid() is not null);
drop policy if exists renewal_types_admin on public.renewal_types;
create policy renewal_types_admin on public.renewal_types for all using (public.kc_is_staff()) with check (public.kc_is_staff());

create table if not exists public.student_renewals (
  student_id uuid not null references public.students(id) on delete cascade,
  type_key text not null references public.renewal_types(key) on delete cascade,
  due_date date,                 -- next due
  last_renewed date,
  paid_at timestamptz,           -- payment received (admin)
  paid_amount numeric(8,2),
  paid_method text,
  early boolean not null default false,   -- paid / collected early: student sees it as renewed, admin keeps it until Check done
  note text,
  updated_at timestamptz not null default now(),
  primary key (student_id, type_key)
);
alter table public.student_renewals enable row level security;
drop policy if exists student_renewals_admin on public.student_renewals;
create policy student_renewals_admin on public.student_renewals for all using (public.kc_is_staff()) with check (public.kc_is_staff());
drop policy if exists student_renewals_own on public.student_renewals;
create policy student_renewals_own on public.student_renewals for select
  using (student_id in (select public.kc_my_student_ids()) or student_id in (select public.kc_my_child_student_ids()));

create or replace function public.kc_renewals_seed() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is not null and not public.kc_is_staff() then raise exception 'Admins only'; end if;   -- SQL editor (no login) is allowed
  insert into student_renewals (student_id, type_key, due_date)
  select s.id, t.key,
    case t.rule
      when 'anniversary' then (case when m.joined_date is null then null else
        (select d from (select (m.joined_date + make_interval(years => y))::date d from generate_series(1, 100) y) x where d >= current_date order by d limit 1) end)
      when 'january' then make_date(extract(year from current_date)::int + case when current_date > make_date(extract(year from current_date)::int, 1, 1) then 1 else 0 end, 1, 1)
      else null end
  from renewal_types t
  join students s on (t.grp = 'KRBA' and s.discipline = 'KRBA') or (t.grp = 'PKA' and coalesce(s.discipline, 'PKA') <> 'KRBA') or (t.grp = 'KR' and s.is_kr)
  join members m on m.id = s.member_id and m.status = 'active'
  where t.active
  on conflict (student_id, type_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.kc_renewals_seed() from public, anon;
grant execute on function public.kc_renewals_seed() to authenticated;

notify pgrst, 'reload schema';
select public.kc_renewals_seed() as rows_added;   -- fills in KRBA students now (the app keeps it topped up)
