-- 🎭 Show feedback: a short form after a show (public link + a card in the athlete / parent apps).
-- Anyone with the link can send it (no login); only staff can read the answers. Safe to run more than once.
alter table public.show_events add column if not exists feedback_open boolean not null default false;

create table if not exists public.show_feedback (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.show_events(id) on delete cascade,
  enjoyed boolean, come_again boolean, day_ok boolean, time_ok boolean, food_ok boolean,
  sponsor boolean,                       -- would like to sponsor next year (Sara to contact)
  take_part text check (take_part in ('yes', 'no', 'maybe')),   -- you / your child in the next show
  favourite text,                        -- favourite section of the evening
  venue_rating int check (venue_rating between 1 and 5),
  comments text,
  name text, contact text,               -- optional (anonymous unless given)
  created_at timestamptz not null default now()
);
alter table public.show_feedback enable row level security;
grant insert on public.show_feedback to anon, authenticated;

drop policy if exists show_feedback_send on public.show_feedback;
create policy show_feedback_send on public.show_feedback for insert to anon, authenticated
  with check (exists (select 1 from public.show_events e where e.id = event_id and e.feedback_open));
drop policy if exists show_feedback_staff_read on public.show_feedback;
create policy show_feedback_staff_read on public.show_feedback for select using (public.kc_is_staff());
drop policy if exists show_feedback_admin on public.show_feedback;
create policy show_feedback_admin on public.show_feedback for delete using (public.kc_has_role(array['admin']));

-- the public page needs to read the show's name / date (not drafts)
grant select on public.show_events to anon;

notify pgrst, 'reload schema';
select 'show feedback ready' as done;
