-- 📚 Library: "no faces found" check (Dec 2026).
-- The admin's browser looks at each photo for faces. It only COUNTS faces -- it never works out
-- who anyone is (no face recognition model is loaded, nothing biometric is stored).
-- Photos with no faces found are only SUGGESTED as "No one recognisable": an admin still looks and confirms.
-- Adds columns only: no existing data is changed.
alter table public.media_items
  add column if not exists face_count int,
  add column if not exists faces_checked_at timestamptz;

create index if not exists media_items_face_scan_idx on public.media_items (faces_checked_at) where kind = 'photo' and status = 'unchecked';

select count(*) filter (where kind = 'photo' and status = 'unchecked' and not coalesce(missing, false)) photos_to_scan,
       count(*) filter (where faces_checked_at is not null) scanned
from public.media_items;
