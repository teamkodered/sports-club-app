-- Lets staff see which CCTV hours the sync left out as "quiet" (it was hidden from everyone),
-- then lists the DAYTIME ones -- those are being fetched again by sync v6.
drop policy if exists cctv_skipped_staff_read on public.cctv_skipped_clips;
create policy cctv_skipped_staff_read on public.cctv_skipped_clips for select using (public.kc_is_any_staff());

select camera_name, recorded_at, motion_event_count
from public.cctv_skipped_clips
where (recorded_at at time zone 'UTC')::time between '06:00' and '22:30'
order by recorded_at desc;
