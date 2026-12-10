-- CCTV archive (Dec 2026): clips over 90 days old are kept on the backup drive at the centre and cleared
-- from the app's storage (tools/cctv/cctv_archive.py). The clip row stays, marked archived, with its path on the drive.
alter table public.cctv_clips add column if not exists archived_at timestamptz;
alter table public.cctv_clips add column if not exists backup_path text;
create index if not exists cctv_clips_archive_idx on public.cctv_clips (recorded_at) where archived_at is null;

-- athletes' "My session footage": leave out archived clips
create or replace function public.kc_my_session_footage(p_days int default 45)
returns table (session_date date, label text, win_start timestamp, win_end timestamp, clip_id uuid, camera_name text,
               recorded_at timestamptz, duration_seconds int, storage_path text)
language plpgsql stable security definer set search_path = public as $$
declare cfg jsonb; v_student uuid; v_from time; v_to time;
begin
  select value into cfg from settings where key = 'athlete_footage';
  if cfg is null or coalesce((cfg->>'enabled')::boolean, false) = false then return; end if;
  select s.id into v_student from students s join members m on m.id = s.member_id where m.auth_id = auth.uid() limit 1;
  if v_student is null then return; end if;
  v_from := coalesce(nullif(cfg->>'day_from', ''), '06:00')::time; v_to := coalesce(nullif(cfg->>'day_to', ''), '17:00')::time;
  return query
  with att as (
    -- opened classes: the class time on that day
    select a.session_date as d, a.class_id as cid, c.name || ' ' || to_char(c.start_time::time, 'HH24:MI') as lbl,
           (a.session_date + c.start_time::time)::timestamp as ws,
           (a.session_date + coalesce(c.end_time::time, c.start_time::time + interval '60 minutes'))::timestamp as we
    from attendance a join classes c on c.id = a.class_id
    where a.student_id = v_student and a.session_date >= current_date - p_days
      and a.class_id::text in (select jsonb_array_elements_text(coalesce(cfg->'classes', '[]'::jsonb)))
    union all
    -- daytime check-ins (Mon-Fri) with no class: their own check-in -> check-out (or +90 min)
    select a.session_date, null::uuid, 'Check-in ' || to_char(a.attended_at at time zone 'Europe/London', 'HH24:MI'),
           (a.attended_at at time zone 'Europe/London')::timestamp,
           coalesce((a.checked_out_at at time zone 'Europe/London')::timestamp, (a.attended_at at time zone 'Europe/London')::timestamp + interval '90 minutes')
    from attendance a
    where a.student_id = v_student and a.class_id is null and coalesce((cfg->>'day_checkins')::boolean, false)
      and a.session_date >= current_date - p_days and a.attended_at is not null
      and extract(isodow from a.session_date) between 1 and 5
      and (a.attended_at at time zone 'Europe/London')::time between v_from and v_to
  )
  select att.d, att.lbl, att.ws, att.we, k.id, k.camera_name, k.recorded_at, k.duration_seconds, k.storage_path
  from att join cctv_clips k
    -- archived clips (moved to the centre backup drive) can't be played
    on k.archived_at is null and
    -- clip times are the recorder's wall clock saved as UTC digits; 10 min either side; >= 5 min overlap
       (k.recorded_at at time zone 'UTC')::timestamp < att.we + interval '10 minutes'
   and (k.recorded_at at time zone 'UTC')::timestamp + make_interval(secs => coalesce(k.duration_seconds, 0)) > att.ws - interval '10 minutes'
   and least((k.recorded_at at time zone 'UTC')::timestamp + make_interval(secs => coalesce(k.duration_seconds, 0)), att.we + interval '10 minutes')
       - greatest((k.recorded_at at time zone 'UTC')::timestamp, att.ws - interval '10 minutes') >= interval '5 minutes'
   -- cameras hidden from athletes for that class (1 = Bags, 2 = Ring, 3 = Main / any other)
   and not coalesce((cfg->'hidden_cams'->(att.cid::text)) ? (case coalesce(substring(k.camera_name from '(\d+)')::int, 0) when 1 then '1' when 2 then '2' else '3' end), false)
  order by att.d desc, att.ws, k.recorded_at;
end $$;
grant execute on function public.kc_my_session_footage(int) to authenticated;
notify pgrst, 'reload schema';

select count(*) as clips, count(*) filter (where recorded_at < now() - interval '90 days') as over_90_days from cctv_clips;
