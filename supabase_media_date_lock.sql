-- MEDIA LIBRARY: a corrected date stays corrected
-- media_items.date_fixed_from keeps the date Dropbox gave. While it is filled in, the sync
-- (which sends Dropbox's date again every time it re-reads a folder) can't put the old date back.
-- To undo one: set taken_at = date_fixed_from and date_fixed_from = null in the same update.
-- Safe to run again.
alter table public.media_items add column if not exists date_fixed_from timestamptz;
create or replace function public.kc_media_keep_date() returns trigger language plpgsql as $$
begin
  if old.date_fixed_from is not null and new.date_fixed_from is not distinct from old.date_fixed_from
     and new.taken_at is distinct from old.taken_at and coalesce(auth.role(), '') = 'service_role' then
    new.taken_at := old.taken_at;
  end if;
  return new;
end $$;
drop trigger if exists kc_media_keep_date on public.media_items;
create trigger kc_media_keep_date before update of taken_at on public.media_items
  for each row execute function public.kc_media_keep_date();
select tgname from pg_trigger where tgname = 'kc_media_keep_date';
