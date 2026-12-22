-- 🎁 WELCOME PACK -- run once (safe to run again).
--  • welcome_packs: one row per new member -- to give / given / sent, the monthly amount shown,
--    which admin marked them joined (they get the reminders), and a private link for the digital pack.
--  • settings 'monthly_prices': admin-set monthly price per group (PKA £54.50 to start; KRBA / KR later).
--  • kc_welcome_get(token): what the digital welcome page shows (no login needed, link works 60 days).
create table if not exists public.welcome_packs (
  student_id uuid primary key references public.students(id) on delete cascade,
  status text not null default 'to_give' check (status in ('to_give', 'given', 'sent')),
  monthly_amount numeric(8,2),
  joined_by uuid,                         -- members.id of the admin who marked them joined
  joined_at timestamptz not null default now(),
  remind_at timestamptz,                  -- "remind me later"
  given_at timestamptz,
  sent_at timestamptz,
  sent_via text,
  token text unique,
  token_expires timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.welcome_packs enable row level security;
drop policy if exists welcome_packs_admin on public.welcome_packs;
create policy welcome_packs_admin on public.welcome_packs for all using (public.kc_is_staff()) with check (public.kc_is_staff());

insert into public.settings (key, value) values ('monthly_prices', '{"PKA": 54.50}'::jsonb)
on conflict (key) do nothing;

create or replace function public.kc_welcome_get(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'first_name', m.first_name,
    'last_name', m.last_name,
    'house', h.name,
    'monthly', w.monthly_amount,
    'discipline', s.discipline,
    'class_schedule', s.class_schedule,
    'class_time', s.class_time,
    'class_time_2', s.class_time_2,
    'referral_code', m.referral_code,
    'classes', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'day', c.day_of_week, 'time', left(c.start_time::text, 5)) order by c.start_time)
                         from student_class_assignments a join classes c on c.id = a.class_id
                         where a.student_id = s.id and a.end_date is null), '[]'::jsonb))
  from welcome_packs w
  join students s on s.id = w.student_id
  join members m on m.id = s.member_id
  left join houses h on h.id = m.house_id
  where w.token = p_token and w.token is not null and (w.token_expires is null or w.token_expires > now())
$$;
revoke all on function public.kc_welcome_get(text) from public;
grant execute on function public.kc_welcome_get(text) to anon, authenticated;

notify pgrst, 'reload schema';
select 'welcome pack ready' as done;
