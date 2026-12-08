-- 🔔 Time-slot phone notifications (morning / day / evening / night)
-- Part 1: log so each slot only sends once a day
create table if not exists public.slot_push_log (
  student_id uuid not null,
  slot text not null,
  sent_date date not null,
  sent_at timestamptz not null default now(),
  primary key (student_id, slot, sent_date)
);
alter table public.slot_push_log enable row level security;

-- Part 2: anyone (athlete or parent) can save THEIR OWN phone for notifications
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions for all
  using (member_id in (select id from members where auth_id = auth.uid()))
  with check (member_id in (select id from members where auth_id = auth.uid()));

-- Part 3: run every 15 minutes (copies the secret header from the existing check-reminders job)
select cron.schedule('slot-reminders', '*/15 * * * *',
  replace((select command from cron.job where jobname = 'check-reminders'), 'check-reminders', 'slot-reminders'));

-- Check: should list slot-reminders
select jobname, schedule from cron.job where jobname = 'slot-reminders';
