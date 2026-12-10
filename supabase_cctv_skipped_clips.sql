-- CCTV: notes clips the sync script deliberately didn't upload because
-- the activity check found no movement (ACTIVITY_ONLY mode). Lets the
-- script know they're done so it doesn't download them again.
-- Only the sync script (service role key) uses this table, so RLS is on
-- with no policies: nobody else can read or write it.
create table if not exists cctv_skipped_clips (
  id bigserial primary key,
  camera_name text not null,
  recorded_at timestamptz not null,
  motion_event_count int,
  skipped_at timestamptz not null default now(),
  unique (camera_name, recorded_at)
);
alter table cctv_skipped_clips enable row level security;
