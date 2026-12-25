-- 🖼 Finished pictures on a post (admins only). Adds things only: nothing existing is changed or deleted.

-- 1. New spaces on each post. Every existing post starts with none.
alter table marketing_posts
  add column if not exists finished_files   jsonb   not null default '[]',   -- [{path, name, kind, removed}]
  add column if not exists use_finished     boolean not null default false,
  add column if not exists finished_checked boolean not null default false,  -- someone has said who's in it
  add column if not exists finished_people  uuid[]  not null default '{}',   -- empty + checked = no one recognisable
  add column if not exists finished_bout    text check (finished_bout in ('none', 'win', 'loss'));

-- 2. Private storage: admins can add and open files. No rule to change or delete, so files are always kept.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', false, 52428800,
        array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime'])
on conflict (id) do nothing;
drop policy if exists "post media: admin read" on storage.objects;
create policy "post media: admin read" on storage.objects for select to authenticated
  using (bucket_id = 'post-media' and kc_has_role(array['admin']));
drop policy if exists "post media: admin upload" on storage.objects;
create policy "post media: admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-media' and kc_has_role(array['admin']));

-- 3. The check for finished pictures.
create or replace function public.kc_post_finished_check()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  -- a picture added or put back: who's in it has to be checked again, and any approval comes off
  if tg_op = 'UPDATE' and exists (
    select 1 from jsonb_array_elements(new.finished_files) f
    where not coalesce((f->>'removed')::boolean, false)
      and not exists (select 1 from jsonb_array_elements(old.finished_files) o
                      where o->>'path' = f->>'path' and not coalesce((o->>'removed')::boolean, false))
  ) then
    new.finished_checked := false;
    new.finished_bout := null;
    if new.use_finished then new.look_status := 'chosen'; end if;
  end if;
  -- anything that matters changed after approval: approve it again
  if tg_op = 'UPDATE' and old.look_status = 'approved' and new.look_status = 'approved' and (
       new.use_finished is distinct from old.use_finished
    or (new.use_finished and (new.finished_files, new.finished_people, new.finished_checked, new.finished_bout, new.format, new.brand)
          is distinct from (old.finished_files, old.finished_people, old.finished_checked, old.finished_bout, old.format, old.brand))
  ) then
    new.look_status := 'chosen'; new.approved_by := null; new.approved_at := null;
  end if;

  if new.use_finished and new.look_status = 'approved' and (tg_op = 'INSERT' or old.look_status is distinct from 'approved') then
    if not kc_has_role(array['admin']) then
      raise exception 'Only an admin can approve a post''s look';
    end if;
    if not exists (select 1 from jsonb_array_elements(new.finished_files) f where not coalesce((f->>'removed')::boolean, false)) then
      raise exception 'Add the finished picture first';
    end if;
    if not new.finished_checked then
      raise exception 'Can''t approve: say who''s in the finished picture first';
    end if;
    if exists (
      select 1 from unnest(new.finished_people) sid
      left join students s on s.id = sid
      left join library_people p on p.id = sid
      where (case when s.id is not null then s.media_restriction else p.media_consent end) is distinct from 'Yes'
    ) then
      raise exception 'Can''t approve: someone in the finished picture hasn''t got media consent';
    end if;
    -- 🏆 Reels: no lost bouts; Team Kode Red and KRBA must say whether there's a bout, and that it was won
    if new.format = 'reel' and new.finished_bout = 'loss' then
      raise exception 'Can''t approve: a lost bout is in this reel';
    end if;
    if new.format = 'reel' and new.brand in ('KR', 'KRBA') and coalesce(new.finished_bout, '') not in ('none', 'win') then
      raise exception 'Can''t approve: say if this reel has a bout in it, and that it was won';
    end if;
    new.approved_by := auth.uid();
    new.approved_at := now();
  end if;
  return new;
end $function$;
revoke execute on function public.kc_post_finished_check() from public, anon, authenticated;

-- 4. One line added to the Library check, so it steps aside when a finished picture is used.
do $do$
declare d text := pg_get_functiondef('public.kc_post_look_check'::regproc);
begin
  if d not like '%not new.use_finished%' then
    if d not like '%if not new.use_graphic then%' then raise exception 'kc_post_look_check has changed: stop and look'; end if;
    execute replace(d, 'if not new.use_graphic then', 'if not new.use_graphic and not new.use_finished then');
  end if;
end $do$;

drop trigger if exists kc_post_finished_check on marketing_posts;
create trigger kc_post_finished_check before insert or update on marketing_posts
  for each row execute function kc_post_finished_check();
