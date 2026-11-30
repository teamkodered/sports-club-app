-- 📋 ENQUIRIES: contact history, follow-up dates, duplicate check
alter table public.enquiries add column if not exists next_follow_up date;     -- when to chase next (To do today)
alter table public.enquiries add column if not exists duplicate_of uuid;       -- same phone / email as an earlier open enquiry

-- every contact and change, newest first on the card
create table if not exists public.enquiry_events (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries(id) on delete cascade,
  kind text not null,          -- whatsapp | text | email | call | template | outside | status | snooze | note
  detail text, by_name text, created_at timestamptz default now()
);
create index if not exists enquiry_events_enq on public.enquiry_events (enquiry_id, created_at desc);
alter table public.enquiry_events enable row level security;
drop policy if exists enquiry_events_staff on public.enquiry_events;
create policy enquiry_events_staff on public.enquiry_events for all
  using (exists (select 1 from members where auth_id = (select auth.uid()) and role in ('admin', 'captain', 'coach', 'head_coach')))
  with check (exists (select 1 from members where auth_id = (select auth.uid()) and role in ('admin', 'captain', 'coach', 'head_coach')));

-- stage changes are logged by themselves (from anywhere: the app, the form-printed / approved rules...)
create or replace function public.kc_enquiry_status_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into enquiry_events (enquiry_id, kind, detail) values (new.id, 'status', coalesce(old.status, '?') || ' → ' || coalesce(new.status, '?'));
  end if;
  return null;
end $$;
drop trigger if exists kc_enquiry_status_log on public.enquiries;
create trigger kc_enquiry_status_log after update of status on public.enquiries for each row execute function public.kc_enquiry_status_log();

-- a new enquiry with the same phone or email as an open one (last 90 days) is flagged as a possible duplicate
create or replace function public.kc_enquiry_dup_flag() returns trigger language plpgsql security definer set search_path = public as $$
declare d uuid;
begin
  select e.id into d from enquiries e
  where e.id <> new.id and coalesce(e.status, '') not in ('joined', 'not_interested') and e.created_at > now() - interval '90 days'
    and ((length(kc_digits(new.contact_phone)) >= 9 and kc_digits(e.contact_phone) = kc_digits(new.contact_phone))
      or (coalesce(new.contact_email, '') <> '' and lower(trim(e.contact_email)) = lower(trim(new.contact_email))))
  order by e.created_at limit 1;
  if d is not null then update enquiries set duplicate_of = d where id = new.id; end if;
  return null;
end $$;
drop trigger if exists kc_enquiry_dup_flag on public.enquiries;
create trigger kc_enquiry_dup_flag after insert on public.enquiries for each row execute function public.kc_enquiry_dup_flag();

notify pgrst, 'reload schema';
select 'ok' as done;

-- 🎉 welcome message sent after joining (To do today → Joined)
alter table public.enquiries add column if not exists welcome_sent_at timestamptz;
notify pgrst, 'reload schema';
