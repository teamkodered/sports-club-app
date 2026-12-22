"""
CCTV automation -- Stage 4: the real thing.

Checks every camera channel on the DVR, finds any recordings since the
last time this ran (tracked via Supabase itself, not a local file --
so this keeps working correctly even if this script later moves to a
different permanent computer), downloads new ones, uploads them to
Cloudflare R2, and records each clip in the cctv_clips table.

Safe to run repeatedly / on a schedule -- it always double-checks
against Supabase before downloading anything, so nothing ever gets
uploaded twice even if it's run again before the next scheduled time.

Version 2 (30/09/2026):
  - Cameras take turns, one clip each per round, so a big backlog on
    one camera can no longer starve the others.
  - Oldest first per camera, and a camera stops for the run at its first
    failed clip -- so a failed hour is retried next run instead of being
    skipped forever (the next run starts from the newest saved clip).
  - Keeps going round after round until every camera is caught up,
    re-asking the DVR for the next batch when one runs out.
  - Every log line is timestamped.
  - Supabase lookups retry when the internet drops (DNS errors etc.).
  - A lock file stops two copies running at once.
  - Secrets moved to cctv_secrets.py.

Version 3 (01/10/2026):
  - Clips the DVR has already overwritten (it keeps ~11 days) are
    skipped instead of blocking that camera forever.
  - The next clip downloads/processes while the current one uploads
    (~15 min a clip instead of ~23), so it can catch up.
  - MAX_BACKLOG_DAYS = 2: jumps ahead, giving up the older backlog.
  - Optional ACTIVITY_ONLY mode (off by default): quiet clips aren't
    uploaded, just noted in cctv_skipped_clips.

Version 6 (22/12/2026):
  - Quiet clips are only left out at night (NIGHT_FROM-NIGHT_TO); every daytime hour is uploaded,
    and daytime hours left out earlier are fetched again (GAP_FILL_DAYS = 10).

Version 5 (10/12/2026):
  - Each uploaded clip is also copied to the backup drive (a USB drive with a
    'KR CCTV Backup' folder). cctv_archive.py then clears clips over 90 days
    old from R2 once the drive copy is checked.
  - ACTIVITY_ONLY switched on (needs supabase_cctv_skipped_clips.sql run first).
  - Fills gaps: every run looks back GAP_FILL_DAYS (3) and uploads any hour
    that's missing, not only clips newer than the last saved one -- so a
    failed / skipped hour no longer disappears for good.

Version 4 (25/11/2026):
  - H.265 clips are labelled 'hvc1' (was the DVR's 'hev1') so iPhones can play
    them -- tag only, no re-encode. Older clips: run cctv_fix_hvc1.py once.
"""
import requests
from requests.auth import HTTPDigestAuth
import xml.etree.ElementTree as ET
import boto3
import os
import subprocess
import imageio_ffmpeg
import uuid
import time
import tempfile
from datetime import datetime, timedelta, timezone
from concurrent.futures import ThreadPoolExecutor
import builtins
import sys

# Every log line gets a local timestamp, so the logs show how long each
# step and each clip really takes.
def print(*args, **kwargs):  # noqa: A001 -- deliberately shadows builtin
    builtins.print(datetime.now().strftime("[%d/%m %H:%M:%S]"), *args, **kwargs)

# --- Secrets live in cctv_secrets.py (same folder), NOT in this file,
# so this script can be shared/pasted safely. See cctv_secrets_TEMPLATE.py.
from cctv_secrets import (
    DVR_IP, DVR_USERNAME, DVR_PASSWORD,
    R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, R2_BUCKET,
    SUPABASE_URL, SUPABASE_SERVICE_KEY,
)

# If a camera has never been synced before, only look back this far on
# the very first run (continuous 24/7 recording means going back
# further would mean downloading a huge backlog all at once).
FIRST_RUN_LOOKBACK_HOURS = 2

# Optional: never go further back than this many days, even if a camera's
# last synced clip is older. None = off (keep working through the whole
# backlog, oldest first). The DVR only keeps about 11 days anyway; setting
# e.g. 2 makes recent footage appear sooner by giving up the older backlog.
MAX_BACKLOG_DAYS = 2

# Activity-only mode: when True, a clip the activity check finds NO
# movement in is not uploaded (saves upload time and storage) -- it's
# noted in the cctv_skipped_clips table instead so it isn't downloaded
# again. Clips where the check fails or finds activity are always kept.
# Quiet clips are NOT recoverable later once the DVR overwrites them.
# Needs supabase_cctv_skipped_clips.sql run first.
ACTIVITY_ONLY = True

# Backup drive: every clip that's uploaded is also copied to a USB drive at the
# centre (no extra internet). The drive is found by a folder with this name in
# its top level, on any drive letter -- so swapping in a new drive just means
# creating the folder on it. No drive plugged in = no copy (the sync carries on).
BACKUP_FOLDER = "KR CCTV Backup"
BACKUP_MIN_FREE_GB = 20

# Version 5: each run looks back this many days and uploads any hour that's
# missing (failed / skipped earlier), not just what's newer than the last clip.
# The DVR keeps about 11 days, so up to 10 works for a one-off catch-up.
GAP_FILL_DAYS = 10

# Version 6 (22/12/2026): the movement check missed real sessions (a wide CCTV view of people training
# barely changes the picture), so whole daytime hours were left out. Now a quiet clip is only left out
# if it's entirely in the NIGHT window below (recorder clock); every daytime hour is always uploaded.
# Daytime hours left out before are no longer counted as done, so the 10-day look-back re-uploads them
# (the recorder keeps about 11 days).
NIGHT_FROM = "22:30"
NIGHT_TO = "06:00"


def _mins(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def is_night_clip(start_iso, end_iso=None):
    """True when the clip lies wholly inside NIGHT_FROM..NIGHT_TO (crossing midnight)."""
    def in_night(iso):
        t = str(iso)[11:16]
        if len(t) < 5:
            return False
        m = _mins(t)
        a, b = _mins(NIGHT_FROM), _mins(NIGHT_TO)
        return m >= a or m < b if a > b else a <= m < b
    if not in_night(start_iso):
        return False
    return end_iso is None or in_night(end_iso)

NS = {"h": "http://www.hikvision.com/ver20/XMLSchema"}
DVR_AUTH = HTTPDigestAuth(DVR_USERNAME, DVR_PASSWORD)

s3 = boto3.client(
    "s3", endpoint_url=R2_ENDPOINT,
    aws_access_key_id=R2_ACCESS_KEY_ID, aws_secret_access_key=R2_SECRET_ACCESS_KEY,
    region_name="auto",
)


def supabase_headers():
    return {
        "apikey": SUPABASE_SERVICE_KEY,
        "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}",
        "Content-Type": "application/json",
    }


def get_channels():
    url = f"http://{DVR_IP}/ISAPI/System/Video/inputs/channels"
    resp = requests.get(url, auth=DVR_AUTH, timeout=10)
    if resp.status_code != 200:
        print(f"  Unexpected response fetching channels: {resp.status_code}")
        print(resp.text[:1000])
        return []
    try:
        root = ET.fromstring(resp.text)
    except ET.ParseError as e:
        print(f"  Could not parse channels response as XML: {e}")
        print("  --- Raw response ---")
        print(resp.text[:1000])
        return []
    channels = []
    for ch in root.findall(".//h:VideoInputChannel", NS):
        chan_id = ch.findtext("h:id", namespaces=NS)
        name = ch.findtext("h:name", namespaces=NS)
        res = ch.findtext("h:resDesc", namespaces=NS)
        if res and res.strip().upper() != "NO VIDEO":
            channels.append({"id": int(chan_id), "name": name})
    return channels


def supabase_get(url, attempts=4):
    """GET from Supabase, retrying when the gym's internet blips (the
    'Failed to resolve ... getaddrinfo failed' errors in the logs) --
    30s, 60s, 90s between tries -- instead of giving up on the camera."""
    for attempt in range(1, attempts + 1):
        try:
            resp = requests.get(url, headers=supabase_headers(), timeout=15)
            if resp.status_code == 200:
                return resp.json()
            print(f"    Supabase lookup attempt {attempt}/{attempts} failed: {resp.status_code} {resp.text[:200]}")
        except requests.exceptions.RequestException as e:
            print(f"    Supabase lookup attempt {attempt}/{attempts} failed: {e}")
        if attempt < attempts:
            time.sleep(30 * attempt)
    raise RuntimeError("Supabase unreachable after retries")


def get_last_synced_time(camera_name):
    """Most recent recorded_at we already have for this camera, or None
    if we've never synced it before."""
    url = f"{SUPABASE_URL}/rest/v1/cctv_clips?camera_name=eq.{camera_name}&select=recorded_at&order=recorded_at.desc&limit=1"
    times = [r["recorded_at"] for r in supabase_get(url)]
    if ACTIVITY_ONLY:
        # A skipped quiet clip counts as "done" too, or every run would
        # download it again.
        url = f"{SUPABASE_URL}/rest/v1/cctv_skipped_clips?camera_name=eq.{camera_name}&select=recorded_at&order=recorded_at.desc&limit=1"
        times += [r["recorded_at"] for r in supabase_get(url)]
    if times:
        return max(datetime.fromisoformat(t.replace("Z", "+00:00")) for t in times)
    return None


def already_have_clip(camera_name, start_time_str):
    url = f"{SUPABASE_URL}/rest/v1/cctv_clips?camera_name=eq.{camera_name}&recorded_at=eq.{start_time_str}&select=id"
    if len(supabase_get(url)) > 0:
        return True
    if ACTIVITY_ONLY and is_night_clip(start_time_str):   # a daytime "quiet" note no longer counts as done
        url = f"{SUPABASE_URL}/rest/v1/cctv_skipped_clips?camera_name=eq.{camera_name}&recorded_at=eq.{start_time_str}&select=id"
        return len(supabase_get(url)) > 0
    return False


def record_skipped(camera_name, start_iso, motion_event_count):
    """Notes a quiet clip that wasn't uploaded (activity-only mode)."""
    row = {"camera_name": camera_name, "recorded_at": start_iso, "motion_event_count": motion_event_count}
    for attempt in range(1, 4):
        try:
            resp = requests.post(f"{SUPABASE_URL}/rest/v1/cctv_skipped_clips", headers=supabase_headers(), json=row, timeout=15)
            if resp.status_code in (200, 201, 409):  # 409 = already noted
                return True
            print(f"    Skipped-clip record attempt {attempt}/3 failed: {resp.status_code} {resp.text[:200]}")
        except requests.exceptions.RequestException as e:
            print(f"    Skipped-clip record attempt {attempt}/3 failed: {e}")
        time.sleep(15 * attempt)
    return False


def search_recordings(track_id, start, end):
    url = f"http://{DVR_IP}/ISAPI/ContentMgmt/search"
    body = f"""<?xml version="1.0" encoding="UTF-8"?>
<CMSearchDescription>
  <searchID>{uuid.uuid4()}</searchID>
  <trackList><trackID>{track_id}</trackID></trackList>
  <timeSpanList>
    <timeSpan>
      <startTime>{start.strftime('%Y-%m-%dT%H:%M:%SZ')}</startTime>
      <endTime>{end.strftime('%Y-%m-%dT%H:%M:%SZ')}</endTime>
    </timeSpan>
  </timeSpanList>
  <maxResults>40</maxResults>
  <searchResultPostion>0</searchResultPostion>
  <metadataList><metadataDescriptor>//recordType.meta.std-cgi.com</metadataDescriptor></metadataList>
</CMSearchDescription>"""
    resp = requests.post(url, data=body, headers={"Content-Type": "application/xml"}, auth=DVR_AUTH, timeout=30)
    if resp.status_code != 200:
        print(f"    Search failed: {resp.status_code}")
        return []

    root = ET.fromstring(resp.text)
    results = []
    for m in root.findall(".//h:searchMatchItem", NS):
        start_t = m.findtext(".//h:startTime", namespaces=NS)
        end_t = m.findtext(".//h:endTime", namespaces=NS)
        uri = m.findtext(".//h:playbackURI", namespaces=NS)
        # e.g. "recordType.meta.hikvision.com/timing" -> "timing" (also
        # seen: "motion", "alarm", "manual" on other Hikvision units) --
        # the last segment after the final "/" is the actual record
        # type; kept alongside each clip so genuine motion-triggered
        # segments could eventually be told apart from continuous/
        # scheduled recording, if this DVR is ever set up to produce both.
        descriptor = m.findtext(".//h:metadataDescriptor", namespaces=NS)
        record_type = descriptor.rsplit("/", 1)[-1] if descriptor else None
        if start_t and end_t and uri:
            results.append({"start": start_t, "end": end_t, "uri": uri, "record_type": record_type})
    return results


def download_clip(playback_uri, local_path, max_retries=3):
    """A dropped connection mid-download used to crash the whole script
    (see ConnectionResetError in the logs) -- now retries a few times
    with a short wait in between before giving up on just this one
    clip, which will simply get picked up again on the next run since
    it never made it into the database."""
    url = f"http://{DVR_IP}/ISAPI/ContentMgmt/download"
    body = f"""<?xml version="1.0" encoding="UTF-8"?>
<downloadRequest><playbackURI>{playback_uri}</playbackURI></downloadRequest>"""
    for attempt in range(1, max_retries + 1):
        try:
            resp = requests.post(url, data=body, headers={"Content-Type": "application/xml"}, auth=DVR_AUTH, stream=True, timeout=60)
            if resp.status_code in (400, 404):
                # The DVR refusing a clip it listed almost always means it
                # has just overwritten it (it keeps ~11 days). One retry in
                # case it was a blip; after that it's gone for good.
                if attempt < max_retries:
                    print(f"    Download refused ({resp.status_code}) -- retrying once in 30s ...")
                    time.sleep(30)
                    continue
                print(f"    Download refused ({resp.status_code}) -- the DVR no longer has this clip.")
                return "gone"
            if resp.status_code != 200:
                print(f"    Download failed: {resp.status_code}")
                return False
            with open(local_path, "wb") as f:
                for chunk in resp.iter_content(chunk_size=1024 * 1024):
                    if chunk:
                        f.write(chunk)
            return True
        except (requests.exceptions.RequestException, ConnectionError, OSError) as e:
            print(f"    Download attempt {attempt}/{max_retries} failed: {e}")
            if attempt < max_retries:
                wait = 10 * attempt
                print(f"    Retrying in {wait}s ...")
                time.sleep(wait)
    print(f"    Giving up on this clip after {max_retries} attempts -- will retry next run.")
    return False


def remux_faststart(input_path, output_path):
    """Raw DVR exports keep their metadata index (the 'moov atom') at
    the END of the file, which most browsers can't play -- they only
    fetch the first chunk up front and never find it, so playback
    silently does nothing (0:00 duration, pressing play has no effect).
    This rewrites the file with that index moved to the front instead.
    The video track is copied untouched (-c:v copy -- fast, lossless,
    no quality loss even on large files); only the audio gets
    re-encoded to AAC, because these DVR exports use an old PCM mu-law
    audio format that MP4 containers can't hold directly -- a pure
    copy remux fails outright on the audio track otherwise."""
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    # Nov 2026: the DVR's H.265 is labelled 'hev1', which iPhones refuse to play
    # (black screen in every iPhone browser) -- Apple needs 'hvc1'. Relabelling is
    # just a tag on the copy (no re-encode, no quality loss). Only applied when the
    # video really is H.265, so an H.264 clip is never mislabelled.
    probe = subprocess.run([ffmpeg_exe, "-hide_banner", "-i", input_path], capture_output=True, text=True)
    is_hevc = "Video: hevc" in (probe.stderr or "")
    tag = ["-tag:v", "hvc1"] if is_hevc else []
    result = subprocess.run(
        [ffmpeg_exe, "-y", "-i", input_path, "-c:v", "copy", *tag, "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", output_path],
        capture_output=True, text=True,
    )
    if result.returncode != 0:
        print(f"    ffmpeg remux failed: {result.stderr[-500:]}")
        return False
    return True


def detect_motion(video_path, scene_threshold=0.10, sample_fps=1):
    """
    Analyses the actual downloaded video file for meaningful movement --
    entirely independent of the DVR's own recording schedule/motion
    settings, since this DVR's schedule only supports Continuous OR
    Event per time block, not both together (switching a block to
    Event was found to silently replace Continuous recording for that
    block, risking a real gap in coverage -- not worth the trade for
    motion tagging). This runs after the clip is already safely
    downloaded via continuous recording, so it can never affect what
    actually gets recorded.

    Uses ffmpeg's scene-change detection filter on a reduced 1fps
    version of the clip (fast enough for an hour-long file, and frame-
    perfect accuracy isn't needed here) -- counts how many sampled
    frames show a significant enough change to likely be real movement
    rather than lighting flicker or camera noise. scene_threshold may
    need tuning after seeing real results: too low picks up flicker as
    "activity", too high misses genuine but subtle movement.

    Returns (motion_detected: bool, event_count: int) -- (None, None)
    if the analysis itself fails, so a clip is never wrongly marked as
    "no activity" just because this step broke.
    """
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    try:
        result = subprocess.run(
            [ffmpeg_exe, "-i", video_path, "-vf", f"fps={sample_fps},select='gt(scene,{scene_threshold})',showinfo", "-f", "null", "-"],
            capture_output=True, text=True, timeout=300,
        )
    except subprocess.TimeoutExpired:
        print("    Motion detection timed out -- skipping for this clip.")
        return None, None
    except Exception as e:
        print(f"    Motion detection failed to run: {e}")
        return None, None

    event_count = result.stderr.count("pts_time:")
    return event_count > 0, event_count


def find_backup_root():
    """The 'KR CCTV Backup' folder on whichever drive has it, or None."""
    import string
    for letter in string.ascii_uppercase[3:]:   # D: onwards
        root = f"{letter}:\\{BACKUP_FOLDER}"
        if os.path.isdir(root):
            return root
    return None


def backup_copy(storage_path, local_path):
    """Copy a clip to the backup drive at the same path as in R2. Never fails the sync."""
    import shutil
    try:
        root = find_backup_root()
        if not root:
            return
        dest = os.path.join(root, *storage_path.split("/"))
        if os.path.exists(dest) and os.path.getsize(dest) == os.path.getsize(local_path):
            return
        if shutil.disk_usage(root).free < BACKUP_MIN_FREE_GB * 1024 ** 3:
            print(f"    Backup drive nearly full -- not copied. Swap in a new drive (create a '{BACKUP_FOLDER}' folder on it).")
            return
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        shutil.copyfile(local_path, dest + ".part")
        os.replace(dest + ".part", dest)
        print(f"    Copied to backup drive: {dest}")
    except Exception as e:
        print(f"    Backup copy failed ({e}) -- the archive step will fetch it from R2 later.")


def upload_and_record(camera_name, start_iso, end_iso, local_path, record_type=None, motion_detected=None, motion_event_count=None, max_retries=3):
    file_size = os.path.getsize(local_path)
    duration = (datetime.fromisoformat(end_iso.replace("Z", "+00:00")) - datetime.fromisoformat(start_iso.replace("Z", "+00:00"))).total_seconds()
    storage_path = f"{camera_name.replace(' ', '_')}/{start_iso.replace(':', '-')}.mp4"
    backup_copy(storage_path, local_path)

    # Camera 01's clips are large enough that the R2 multipart upload
    # was seeing the connection drop partway through (EndpointConnectionError
    # in the logs, sometimes 100+ parts in) -- retries a few times with
    # a longer wait before giving up, same reasoning as the download
    # retry above.
    uploaded = False
    for attempt in range(1, max_retries + 1):
        try:
            s3.upload_file(local_path, R2_BUCKET, storage_path, ExtraArgs={"ContentType": "video/mp4"})
            uploaded = True
            break
        except Exception as e:
            print(f"    Upload attempt {attempt}/{max_retries} failed: {e}")
            if attempt < max_retries:
                wait = 15 * attempt
                print(f"    Retrying in {wait}s ...")
                time.sleep(wait)
    if not uploaded:
        print(f"    Giving up on uploading this clip after {max_retries} attempts -- will retry next run.")
        return False

    row = {
        "camera_name": camera_name,
        "recorded_at": start_iso,
        "duration_seconds": int(duration),
        "storage_path": storage_path,
        "file_size_bytes": file_size,
        "record_type": record_type,
        "motion_detected": motion_detected,
        "motion_event_count": motion_event_count,
    }
    # A transient network hiccup here (e.g. the 504 Gateway Timeout
    # seen in practice) previously just logged a warning and moved on,
    # leaving the clip uploaded to R2 but invisible in the app (which
    # reads from this database record, not R2 directly). Retries a
    # couple of times before giving up, same reasoning as the
    # download/upload retries above.
    db_recorded = False
    for attempt in range(1, 3):
        try:
            resp = requests.post(f"{SUPABASE_URL}/rest/v1/cctv_clips", headers=supabase_headers(), json=row, timeout=15)
            if resp.status_code in (200, 201):
                db_recorded = True
                break
            print(f"    Database record attempt {attempt}/2 failed: {resp.status_code} {resp.text[:200]}")
        except requests.exceptions.RequestException as e:
            print(f"    Database record attempt {attempt}/2 failed: {e}")
        if attempt < 2:
            time.sleep(10)
    if not db_recorded:
        print(f"    Warning: uploaded to R2 but failed to record in database after 2 attempts -- will redo this clip next run.")
        return False
    return True


def prepare_clip(camera_name, rec):
    """Download -> fix for browser playback -> motion check. Runs while
    the previous clip is still uploading. Returns a dict for the upload
    step, "gone" if the DVR no longer has the clip, or None on failure."""
    print(f"  [{camera_name}] {rec['start']} -> {rec['end']} -- downloading ...")
    clip_tag = uuid.uuid4().hex[:8]
    local_path = os.path.join(tempfile.gettempdir(), f"cctv_temp_clip_{clip_tag}.mp4")
    fixed_path = os.path.join(tempfile.gettempdir(), f"cctv_temp_clip_{clip_tag}_fixed.mp4")
    started = time.time()
    try:
        got = download_clip(rec["uri"], local_path)
        if got == "gone":
            return "gone"
        if not got:
            return None
        print(f"    [{camera_name}] Fixing for browser playback ...")
        if not remux_faststart(local_path, fixed_path):
            print(f"    [{camera_name}] Skipping upload -- will retry this clip next run.")
            remove_quietly(fixed_path)
            return None
        print(f"    [{camera_name}] Checking for activity ...")
        motion_detected, motion_event_count = detect_motion(fixed_path)
        print(f"    [{camera_name}] Ready in {(time.time() - started) / 60:.1f} min.")
        return {"camera": camera_name, "rec": rec, "path": fixed_path, "started": started,
                "motion_detected": motion_detected, "motion_event_count": motion_event_count}
    finally:
        remove_quietly(local_path)


def upload_prepared(p):
    print(f"    [{p['camera']}] Uploading {p['rec']['start']} to R2 ...")
    return upload_and_record(p["camera"], p["rec"]["start"], p["rec"]["end"], p["path"], record_type=p["rec"].get("record_type"),
                             motion_detected=p["motion_detected"], motion_event_count=p["motion_event_count"])


def remove_quietly(path):
    try:
        if path and os.path.exists(path):
            os.remove(path)
    except OSError:
        pass


def _ts(t):
    """DVR / database time string -> datetime (UTC), so '...Z' and '...+00:00' match."""
    return datetime.fromisoformat(str(t).replace("Z", "+00:00"))


def saved_starts(camera_name, since):
    """Every start time already saved for this camera since `since` (one lookup
    instead of one per clip). Includes quiet clips in activity-only mode."""
    since_s = since.strftime('%Y-%m-%dT%H:%M:%S')
    have = set()
    tables = ["cctv_clips"] + (["cctv_skipped_clips"] if ACTIVITY_ONLY else [])
    for table in tables:
        offset = 0
        while True:
            url = (f"{SUPABASE_URL}/rest/v1/{table}?camera_name=eq.{camera_name}&recorded_at=gte.{since_s}"
                   f"&select=recorded_at&order=recorded_at&limit=1000&offset={offset}")
            rows = supabase_get(url)
            # skipped (quiet) clips only count as done if they were at night -- see NIGHT_FROM
            have |= {_ts(r["recorded_at"]) for r in rows if table == "cctv_clips" or is_night_clip(r["recorded_at"])}
            if len(rows) < 1000:
                break
            offset += 1000
    return have


def fetch_pending(camera_name, track_id, now, exclude=()):
    """Every recording on the DVR for this camera that isn't in the database
    yet, oldest first.

    Version 5: instead of only looking AFTER the newest saved clip, it looks
    back over the last GAP_FILL_DAYS and fills any hole -- an hour that failed
    or was skipped (e.g. Bags / Main missing 17:00-18:00 on 9 Dec while the
    hours either side saved) is picked up on the next run, as long as the DVR
    still has it (~11 days)."""
    last_synced = get_last_synced_time(camera_name)
    if last_synced is None:
        search_start = now - timedelta(hours=FIRST_RUN_LOOKBACK_HOURS)
        print(f"  [{camera_name}] Never synced before -- checking the last {FIRST_RUN_LOOKBACK_HOURS}h only ...")
    else:
        search_start = now - timedelta(days=GAP_FILL_DAYS)
        print(f"  [{camera_name}] Newest saved {last_synced}; checking the last {GAP_FILL_DAYS} day(s) for anything missing ...")
    # The DVR returns at most 40 per search, so page through by moving the start on
    recordings, seen, start = [], set(), search_start
    for _ in range(50):
        batch = search_recordings(track_id, start, now)
        fresh = [r for r in batch if r["start"] not in seen]
        for r in fresh:
            seen.add(r["start"])
            recordings.append(r)
        if len(batch) < 40 or not fresh:
            break
        start = max(_ts(r["start"]) for r in batch) + timedelta(seconds=1)
    recordings.sort(key=lambda r: r["start"])
    have = saved_starts(camera_name, search_start - timedelta(days=1))
    # exclude = clips downloaded and still uploading, or found gone this run
    pending = [r for r in recordings if r["start"] not in exclude and _ts(r["start"]) not in have]
    print(f"  [{camera_name}] {len(recordings)} recording(s) found, {len(pending)} missing")
    return pending, bool(pending)


def acquire_lock():
    """Stops two copies running at once (e.g. a manual run while the
    scheduled one is still going), which could upload the same clip
    twice. A lock older than 12h is treated as left over from a crash."""
    lock_path = os.path.join(tempfile.gettempdir(), "cctv_sync.lock")
    if os.path.exists(lock_path) and time.time() - os.path.getmtime(lock_path) < 12 * 3600:
        print("Another sync is already running (lock file present) -- exiting.")
        return None
    with open(lock_path, "w") as f:
        f.write(str(os.getpid()))
    return lock_path


def touch(path):
    try:
        os.utime(path, None)  # keeps the lock "fresh" during long runs
    except OSError:
        pass


def main():
    lock_path = acquire_lock()
    if not lock_path:
        return
    try:
        run()
    finally:
        try:
            os.remove(lock_path)
        except OSError:
            pass


def run():
    print("Checking DVR camera channels ...")
    channels = get_channels()
    print(f"Found {len(channels)} active channel(s): {[c['name'] for c in channels]}")

    # Per camera: queue of pending clips (oldest first), whether the DVR
    # may have more after this batch, whether it's stopped for this run
    # (after a failure, so the failed hour is retried next run rather
    # than skipped), and clips downloaded but still uploading.
    cams = [{"name": c["name"], "track": c["id"] * 100 + 1, "queue": [], "more": True, "stopped": False,
             "saved": 0, "gone": 0, "quiet": 0, "in_flight": set(), "gone_set": set()} for c in channels]
    by_name = {c["name"]: c for c in cams}
    rr = [0]  # round-robin pointer

    def refill():
        now = datetime.now(timezone.utc)
        for cam in cams:
            if cam["stopped"] or cam["queue"] or not cam["more"]:
                continue
            try:
                cam["queue"], cam["more"] = fetch_pending(cam["name"], cam["track"], now, cam["in_flight"] | cam["gone_set"])
                if not cam["queue"]:
                    cam["more"] = False
            except Exception as e:
                print(f"  [{cam['name']}] ERROR looking up recordings: {e} -- skipping this camera for this run.")
                cam["stopped"] = True

    def next_job():
        """Next (camera, recording), taking turns between cameras."""
        refill()
        for _ in range(len(cams)):
            cam = cams[rr[0] % len(cams)]
            rr[0] += 1
            if cam["queue"] and not cam["stopped"]:
                return cam, cam["queue"].pop(0)
        return None

    # Pipeline: while clip N uploads (the slow, internet-bound step, about
    # 15 min), clip N+1 is downloaded and processed (about 8 min, on the
    # gym network) -- so the laptop is never just waiting. At most one
    # upload runs at a time and at most one clip waits, which keeps temp
    # disk use to about two clips.
    pool = ThreadPoolExecutor(max_workers=1)
    pending = None  # (prepared dict, future)

    def finish(item):
        prep, fut = item
        cam = by_name[prep["camera"]]
        try:
            ok = fut.result()
        except Exception as e:
            print(f"    [{cam['name']}] Upload ERROR: {e}")
            ok = False
        remove_quietly(prep["path"])
        cam["in_flight"].discard(prep["rec"]["start"])
        mins = (time.time() - prep["started"]) / 60
        if ok:
            cam["saved"] += 1
            print(f"    [{cam['name']}] {prep['rec']['start']} done in {mins:.1f} min (incl. waiting).")
        else:
            print(f"  [{cam['name']}] Upload failed -- stopping this camera for this run so that hour isn't skipped.")
            cam["stopped"] = True
        touch(os.path.join(tempfile.gettempdir(), "cctv_sync.lock"))

    try:
        while True:
            job = next_job()
            if job is None:
                break
            cam, rec = job
            try:
                if already_have_clip(cam["name"], rec["start"]):
                    continue
                prep = prepare_clip(cam["name"], rec)
            except Exception as e:
                print(f"  [{cam['name']}] ERROR: {e} -- stopping this camera for this run.")
                cam["stopped"] = True
                continue
            if prep == "gone":
                # Already overwritten on the DVR -- nothing can bring it
                # back, so move on rather than getting stuck on it.
                cam["gone"] += 1
                cam["gone_set"].add(rec["start"])
                print(f"  [{cam['name']}] {rec['start']} no longer on the DVR -- skipped.")
                continue
            if prep is None:
                print(f"  [{cam['name']}] Stopping this camera for this run so that hour isn't skipped -- it'll be retried next run.")
                cam["stopped"] = True
                continue
            if ACTIVITY_ONLY and prep["motion_detected"] is False and is_night_clip(rec["start"], rec["end"]):
                # Wait for this camera's previous upload first: if it
                # failed, noting a later clip as done would let the next
                # run skip past the failed hour.
                if pending and pending[0]["camera"] == cam["name"]:
                    finish(pending)
                    pending = None
                remove_quietly(prep["path"])
                if cam["stopped"]:
                    continue
                if record_skipped(cam["name"], rec["start"], prep["motion_event_count"]):
                    cam["quiet"] += 1
                    print(f"  [{cam['name']}] {rec['start']} no activity -- not uploaded.")
                else:
                    print(f"  [{cam['name']}] Couldn't note skipped clip -- stopping this camera for this run.")
                    cam["stopped"] = True
                continue
            if pending:
                finish(pending)
                pending = None
            if cam["stopped"]:
                # Its previous upload just failed -- don't save a later
                # clip past the gap; this one is redone next run too.
                remove_quietly(prep["path"])
                continue
            cam["in_flight"].add(rec["start"])
            pending = (prep, pool.submit(upload_prepared, prep))
        if pending:
            finish(pending)
    finally:
        pool.shutdown(wait=True)

    print("Summary: " + ", ".join(
        f"{c['name']} {c['saved']} saved" + (f", {c['quiet']} quiet (not uploaded)" if c["quiet"] else "") + (f", {c['gone']} already overwritten on DVR" if c["gone"] else "") + (" (stopped early)" if c["stopped"] else "")
        for c in cams))
    print("All cameras checked.")


if __name__ == "__main__":
    main()