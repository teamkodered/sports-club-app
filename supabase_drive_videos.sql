-- Google Drive videos (Dec 2026): Fights / Study rows that LINK to a file in the club Drive "Media"
-- folder (source = 'gdrive', source_ref = Drive file id). Nothing is copied. Adding only.
create unique index if not exists fight_footage_gdrive_uq on public.fight_footage(source_ref) where source = 'gdrive';

-- check line
select count(*) as fights_total, count(*) filter (where source = 'gdrive') as from_drive from public.fight_footage;
