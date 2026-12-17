-- Google Drive videos (Dec 2026): Fights / Study rows that LINK to a file in the club Drive "Media"
-- folder (source = 'gdrive', source_ref = Drive file id). Nothing is copied.

-- 1. A video must have a file, a web link -- or be linked from Dropbox / Google Drive.
--    (The old rule only allowed a file or a web link, so linked Drive and Dropbox bouts were refused.)
alter table public.fight_footage drop constraint if exists fight_footage_file_or_link_check;
alter table public.fight_footage add constraint fight_footage_file_or_link_check
  check (storage_path is not null or link_url is not null or (source in ('dropbox', 'gdrive') and source_ref is not null));

-- 2. The same Drive video can't be added twice.
create unique index if not exists fight_footage_gdrive_uq on public.fight_footage(source_ref) where source = 'gdrive';

notify pgrst, 'reload schema';

-- check line
select count(*) as fights_total, count(*) filter (where source = 'gdrive') as from_drive, count(*) filter (where source = 'dropbox') as from_dropbox from public.fight_footage;
