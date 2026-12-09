-- 🥊 Bouts from the Library (Dec 2026): a Fights video can now be a LINK to a Dropbox file
-- (later Google Drive) instead of a copy in the app's storage. Nothing is copied or changed in Dropbox.
-- source     'upload' (as before) | 'dropbox' | 'gdrive'
-- source_ref Dropbox file id (id:...) -- stays the same even if the file is moved or renamed
-- media_item_id the Library item it came from, so the same video is never added twice
alter table public.fight_footage add column if not exists source text not null default 'upload';
alter table public.fight_footage add column if not exists source_ref text;
alter table public.fight_footage add column if not exists media_item_id uuid references public.media_items(id) on delete set null;
create unique index if not exists fight_footage_media_item_uq on public.fight_footage(media_item_id) where media_item_id is not null;

-- check lines
select count(*) as fights_total, count(*) filter (where source = 'upload') as uploads, count(*) filter (where source = 'dropbox') as from_dropbox from public.fight_footage;
