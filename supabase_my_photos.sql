-- 📸 My photos: an admin shares a Library photo with the ONE athlete tagged in it. View only.
-- The share ends by itself when the photo is hidden or its tags change.
alter table public.media_items add column if not exists shared_with uuid references public.students(id) on delete set null;
alter table public.media_items add column if not exists shared_at timestamptz;
alter table public.media_items add column if not exists shared_by uuid;
create index if not exists media_items_shared_with on public.media_items (shared_with) where shared_with is not null;

create or replace function public.kc_media_share_check() returns trigger language plpgsql security definer set search_path to 'public' as $f$
begin
  if new.shared_with is null then new.shared_at := null; new.shared_by := null; return new; end if;
  if tg_op = 'UPDATE' and new.shared_with is not distinct from old.shared_with then
    -- already shared: hidden, or tags no longer exactly that athlete -> stop sharing
    if new.status = 'binned' or new.student_ids is distinct from array[new.shared_with] then
      new.shared_with := null; new.shared_at := null; new.shared_by := null;
    end if;
    return new;
  end if;
  if not public.kc_has_role(array['admin']) then raise exception 'Only an admin can share a photo'; end if;
  if new.kind <> 'photo' or new.status = 'binned' or new.student_ids is distinct from array[new.shared_with] then
    raise exception 'Only a photo with just that one athlete tagged can be shared';
  end if;
  new.shared_at := now(); new.shared_by := auth.uid();
  return new;
end $f$;
drop trigger if exists kc_media_share_check on public.media_items;
create trigger kc_media_share_check before insert or update of shared_with, student_ids, status on public.media_items
  for each row execute function public.kc_media_share_check();

-- what the signed-in athlete may see (an admin can look at one athlete's list). No file paths are given out.
create or replace function public.kc_my_photos(p_student uuid default null)
returns table(id uuid, taken_at timestamptz, event_name text) language sql stable security definer set search_path to 'public' as $f$
  select i.id, i.taken_at, i.event_name from media_items i
  where i.shared_with is not null and i.student_ids = array[i.shared_with]
    and i.kind = 'photo' and i.status <> 'binned' and not i.missing and not i.is_duplicate
    and (p_student is null or i.shared_with = p_student)
    and (i.shared_with in (select kc_my_student_ids()) or (p_student is not null and kc_has_role(array['admin'])))
  order by i.taken_at desc nulls last
$f$;
revoke all on function public.kc_my_photos(uuid) from public, anon;
grant execute on function public.kc_my_photos(uuid) to authenticated;
