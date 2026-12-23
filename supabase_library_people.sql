-- LIBRARY PEOPLE: people who can be tagged in photos / videos without being a student
-- (coaches with no student record, and past fighters). Separate from students, so member counts,
-- registers and points never change. Admin only. media_consent starts as No: tagged media can be
-- found, but can't be used in posts until consent is Yes.
-- Safe to run again.
create table if not exists public.library_people (
  id uuid primary key default gen_random_uuid(),
  first_name text not null, last_name text not null default '',
  kind text not null default 'past' check (kind in ('coach', 'past')),
  member_id uuid unique references public.members(id) on delete set null,
  media_consent text not null default 'No' check (media_consent in ('Yes', 'No')),
  created_at timestamptz not null default now()
);
alter table public.library_people enable row level security;
drop policy if exists library_people_admin on public.library_people;
create policy library_people_admin on public.library_people for all
  using (public.kc_has_role(array['admin'])) with check (public.kc_has_role(array['admin']));

-- the consent check now also knows these people; anyone it can't find still counts as No
create or replace function public.kc_media_consent_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(array_length(new.student_ids, 1), 0) = 0 then
    new.consent_ok := new.no_one_identifiable;
  else
    new.consent_ok := not exists (
      select 1 from unnest(new.student_ids) sid
      left join students s on s.id = sid
      left join library_people p on p.id = sid
      where (case when s.id is not null then s.media_restriction else p.media_consent end) is distinct from 'Yes');
  end if;
  return new;
end $$;

-- the same check when a post's look is approved (only the consent lookup changed)
CREATE OR REPLACE FUNCTION public.kc_post_look_check()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.look_status = 'approved' and (tg_op = 'INSERT' or old.look_status is distinct from 'approved') then
    if not kc_has_role(array['admin']) then
      raise exception 'Only an admin can approve a post''s look';
    end if;
    if not new.use_graphic then
      if coalesce(array_length(new.media_item_ids, 1), 0) = 0 then
        raise exception 'Choose the media first';
      end if;
      if exists (
        select 1 from unnest(new.media_item_ids) mid
        left join media_items i on i.id = mid
        where i.id is null or i.status <> 'checked' or not i.consent_ok
           or exists (select 1 from unnest(coalesce(i.student_ids, '{}')) sid
                      left join students s on s.id = sid
                      left join library_people p on p.id = sid
                      where (case when s.id is not null then s.media_restriction else p.media_consent end) is distinct from 'Yes')
      ) then
        raise exception 'Can''t approve: the chosen media hasn''t passed the consent check';
      end if;
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  if new.look_status <> 'approved' then new.approved_by := null; new.approved_at := null; end if;
  return new;
end $function$;

-- coaches who have no student record (shared / test logins with one-letter names left out)
insert into public.library_people (first_name, last_name, kind, member_id)
select trim(m.first_name), trim(coalesce(m.last_name, '')), 'coach', m.id
from public.members m left join public.students s on s.member_id = m.id
where m.role in ('head_coach', 'captain', 'coach', 'admin') and s.id is null and length(trim(m.first_name)) > 1
on conflict (member_id) do nothing;

select first_name, last_name, kind, media_consent from public.library_people order by 1;
