"""
CCTV archive (Dec 2026): keeps the app's CCTV storage (Cloudflare R2) to the
last 90 days, with everything older kept on a USB backup drive at the centre.

The backup drive is found by a folder called 'KR CCTV Backup' in its top level
(any drive letter). Clips are stored on it at the same path as in R2, e.g.
    E:\\KR CCTV Backup\\Camera_04\\2026-10-27T17-16-06Z.mp4

Each run, for clips older than KEEP_DAYS:
  1. makes sure the drive has a full copy (the sync script copies new clips as
     it uploads them; anything missing -- e.g. clips from before the drive --
     is downloaded from R2 here, and the size is checked against R2),
  2. clips tagged to an athlete, or with markers (View IT), stay in the app,
  3. only when DELETE_FROM_APP = True: removes the clip from R2 and marks it
     archived in the app (the row stays, with where it is on the drive).
Nothing is ever removed from R2 unless the drive copy is there and the same size.

Runs after the sync in run_cctv_sync.bat, for at most MAX_MINUTES per run so the
next scheduled sync isn't held up. Safe to stop and run again.

Needs supabase_cctv_archive.sql run first.
    python cctv_archive.py
"""
import os
import shutil
import string
import sys
import time
from datetime import datetime, timedelta, timezone

import boto3
import requests
from botocore.exceptions import ClientError

from cctv_secrets import R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, R2_BUCKET, SUPABASE_URL, SUPABASE_SERVICE_KEY

KEEP_DAYS = 90               # clips newer than this always stay in the app
DELETE_FROM_APP = False      # False = only copy to the drive (check it first); True = also clear old clips from R2
BACKUP_FOLDER = "KR CCTV Backup"
MIN_FREE_GB = 20             # stop copying when the drive gets this full
MAX_MINUTES = 40             # per run

s3 = boto3.client("s3", endpoint_url=R2_ENDPOINT, aws_access_key_id=R2_ACCESS_KEY_ID,
                  aws_secret_access_key=R2_SECRET_ACCESS_KEY, region_name="auto")
H = {"apikey": SUPABASE_SERVICE_KEY, "Authorization": f"Bearer {SUPABASE_SERVICE_KEY}", "Content-Type": "application/json"}


def log(*a):
    print(datetime.now().strftime("[%d/%m %H:%M:%S]"), *a, flush=True)


def find_backup_root():
    for letter in string.ascii_uppercase[3:]:   # D: onwards
        root = f"{letter}:\\{BACKUP_FOLDER}"
        if os.path.isdir(root):
            return root
    return None


def sb_get_all(path):
    rows, offset = [], 0
    while True:
        sep = "&" if "?" in path else "?"
        r = requests.get(f"{SUPABASE_URL}/rest/v1/{path}{sep}limit=1000&offset={offset}", headers=H, timeout=30)
        r.raise_for_status()
        batch = r.json()
        rows += batch
        if len(batch) < 1000:
            return rows
        offset += 1000


def sb_patch(clip_id, values):
    r = requests.patch(f"{SUPABASE_URL}/rest/v1/cctv_clips?id=eq.{clip_id}", headers=H, json=values, timeout=30)
    return r.status_code in (200, 204)


def r2_size(key):
    try:
        return s3.head_object(Bucket=R2_BUCKET, Key=key)["ContentLength"]
    except ClientError as e:
        if e.response.get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
            return None
        raise


def main():
    started = time.time()
    root = find_backup_root()
    if not root:
        log(f"No backup drive found (a drive with a '{BACKUP_FOLDER}' folder at the top) -- nothing archived.")
        return
    cutoff = (datetime.now(timezone.utc) - timedelta(days=KEEP_DAYS)).strftime("%Y-%m-%dT%H:%M:%S")
    log(f"Backup drive: {root}  |  clips before {cutoff[:10]}  |  {'copy + clear from app' if DELETE_FROM_APP else 'copy only (DELETE_FROM_APP = False)'}")

    clips = sb_get_all(f"cctv_clips?recorded_at=lt.{cutoff}&archived_at=is.null&select=id,storage_path,recorded_at,backup_path&order=recorded_at")
    keep = {r["clip_id"] for r in sb_get_all("cctv_clip_athletes?select=clip_id")}
    keep |= {r["cctv_clip_id"] for r in sb_get_all("fight_footage_markers?cctv_clip_id=not.is.null&select=cctv_clip_id")}
    log(f"{len(clips)} clip(s) over {KEEP_DAYS} days old still in the app ({sum(c['id'] in keep for c in clips)} tagged -- these stay in the app)")

    copied = cleared = checked = 0
    for c in clips:
        if (time.time() - started) / 60 > MAX_MINUTES:
            log(f"Time's up for this run ({MAX_MINUTES} min) -- carries on next run.")
            break
        key = c["storage_path"]
        dest = os.path.join(root, *key.split("/"))
        rel = os.path.relpath(dest, root)
        try:
            size = r2_size(key)
            have = os.path.getsize(dest) if os.path.exists(dest) else None
            if size is None:
                # already gone from R2 (cleared earlier but not marked) -- mark it if the drive has it
                if have and DELETE_FROM_APP:
                    sb_patch(c["id"], {"archived_at": datetime.now(timezone.utc).isoformat(), "backup_path": rel})
                    cleared += 1
                else:
                    log(f"  {key}: not in R2 and not on the drive -- left alone.")
                continue
            if have != size:
                if shutil.disk_usage(root).free < MIN_FREE_GB * 1024 ** 3:
                    log(f"Backup drive nearly full -- swap in a new drive (with a '{BACKUP_FOLDER}' folder). Stopping.")
                    break
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                s3.download_file(R2_BUCKET, key, dest + ".part")
                os.replace(dest + ".part", dest)
                have = os.path.getsize(dest)
                if have != size:
                    log(f"  {key}: drive copy is the wrong size ({have} vs {size}) -- will retry next run.")
                    continue
                copied += 1
                log(f"  {key}: copied to the drive ({size / 1024 ** 3:.2f} GB)")
            checked += 1
            if c.get("backup_path") != rel:
                sb_patch(c["id"], {"backup_path": rel})
            if DELETE_FROM_APP and c["id"] not in keep:
                s3.delete_object(Bucket=R2_BUCKET, Key=key)
                if sb_patch(c["id"], {"archived_at": datetime.now(timezone.utc).isoformat(), "backup_path": rel}):
                    cleared += 1
                    log(f"  {key}: cleared from the app (on the drive at {rel})")
        except Exception as e:
            log(f"  {key}: ERROR {e} -- will retry next run.")
            for leftover in (dest + ".part",):
                try:
                    os.remove(leftover)
                except OSError:
                    pass
    free = shutil.disk_usage(root).free / 1024 ** 3
    log(f"Archive done: {checked} on the drive and checked, {copied} copied this run, {cleared} cleared from the app. Drive free: {free:.0f} GB")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        log(f"Archive stopped: {e}")
        sys.exit(1)
