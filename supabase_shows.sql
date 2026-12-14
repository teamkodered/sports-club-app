-- 🎭 Shows (e.g. the End of Year Show): admins set one up, students / parents send their interest in
-- the apps (no typing: name, age, class and phone come from the app), admins see the replies, mark paid
-- (by hand) and print lists in age / grade order. Safe to run more than once.

create table if not exists public.show_events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  event_date date,
  doors text,
  venue text,
  info text,                                   -- anything else to tell people (shown under the details)
  price_standard numeric(8,2) not null default 15,
  price_table numeric(8,2) not null default 20,
  closes_on date,                              -- sign-ups can't be sent / changed after this day
  questions jsonb not null default '{"bout":true,"pads":true,"leader":true,"photographer":true,"sponsor":true,"raffle":true}',
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.show_signups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.show_events(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  bout boolean, pads boolean, leader boolean,
  standard_qty int not null default 0 check (standard_qty between 0 and 20),
  table_qty int not null default 0 check (table_qty between 0 and 20),
  photographer boolean,
  sponsor text,                                -- 'business' | 'interested' | 'no'
  raffle text,                                 -- 'business' | 'donate' | 'no'
  contact_phone text,
  acknowledged boolean not null default false,
  paid boolean not null default false,         -- staff only
  paid_at timestamptz,
  staff_note text,                             -- staff only
  submitted_by uuid,                           -- the member who sent it (athlete or parent)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, student_id)
);

-- students / parents can't set paid or the staff note, and can't send after sign-ups close
create or replace function public.kc_show_signup_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ev record;
begin
  if public.kc_has_role(array['admin','captain','coach','leader','head_coach']) then
    new.updated_at := now();
    if new.paid and (tg_op = 'INSERT' or not old.paid) then new.paid_at := now(); end if;
    if not new.paid then new.paid_at := null; end if;
    return new;
  end if;
  select status, closes_on into v_ev from show_events where id = new.event_id;
  if v_ev.status is distinct from 'open' or (v_ev.closes_on is not null and v_ev.closes_on < current_date) then
    raise exception 'Sign-ups for this show have closed';
  end if;
  if tg_op = 'INSERT' then
    new.paid := false; new.paid_at := null; new.staff_note := null;
  else
    new.paid := old.paid; new.paid_at := old.paid_at; new.staff_note := old.staff_note;
  end if;
  new.submitted_by := (select id from members where auth_id = auth.uid() limit 1);
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists kc_show_signup_guard on public.show_signups;
create trigger kc_show_signup_guard before insert or update on public.show_signups
  for each row execute function public.kc_show_signup_guard();

alter table public.show_events enable row level security;
alter table public.show_signups enable row level security;

drop policy if exists show_events_read on public.show_events;
create policy show_events_read on public.show_events for select
  using (status <> 'draft' or public.kc_is_staff());
drop policy if exists show_events_admin on public.show_events;
create policy show_events_admin on public.show_events for all
  using (public.kc_has_role(array['admin'])) with check (public.kc_has_role(array['admin']));

drop policy if exists show_signups_staff_read on public.show_signups;
create policy show_signups_staff_read on public.show_signups for select using (public.kc_is_staff());
drop policy if exists show_signups_admin on public.show_signups;
create policy show_signups_admin on public.show_signups for all
  using (public.kc_has_role(array['admin'])) with check (public.kc_has_role(array['admin']));
-- your own, or your children's
drop policy if exists show_signups_own_read on public.show_signups;
create policy show_signups_own_read on public.show_signups for select
  using (student_id in (select public.kc_my_student_ids()) or student_id in (select public.kc_my_child_student_ids()));
drop policy if exists show_signups_own_insert on public.show_signups;
create policy show_signups_own_insert on public.show_signups for insert
  with check (student_id in (select public.kc_my_student_ids()) or student_id in (select public.kc_my_child_student_ids()));
drop policy if exists show_signups_own_update on public.show_signups;
create policy show_signups_own_update on public.show_signups for update
  using (student_id in (select public.kc_my_student_ids()) or student_id in (select public.kc_my_child_student_ids()))
  with check (student_id in (select public.kc_my_student_ids()) or student_id in (select public.kc_my_child_student_ids()));

notify pgrst, 'reload schema';
select 'shows ready' as done;
