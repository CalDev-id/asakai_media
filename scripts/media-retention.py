#!/usr/bin/python3
"""Reference-aware, backup-gated cleanup; default is read-only."""
import argparse
import datetime as dt
import fcntl
import hashlib
import os
from pathlib import Path
import re
import stat
import subprocess
import sys

KEY = r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|avif)"
KEY_RX = re.compile(rf"^{KEY}$", re.I)
STAMP_RX = re.compile(r"^\d{8}-\d{6}$")
MAX_BATCH = 500
# Must match src/lib/media-references.ts.
LOCK_NAMESPACE, LOCK_KEY = 6172026, 7301

def run_psql(container, database, sql):
    result = subprocess.run(
        ["docker","exec","-i",container,"sh","-c",
         'exec psql -U "$POSTGRES_USER" -d "$1" -qAt -v ON_ERROR_STOP=1 -P pager=off',
         "sh",database],
        input=sql,text=True,capture_output=True,timeout=25,
    )
    if result.returncode:
        if "Asakai retention busy" in result.stderr or "could not obtain lock on relation" in result.stderr:
            raise BlockingIOError("Publisher or database writer active; skipped.")
        raise RuntimeError("Retention SQL failed; no file deletion attempted: " + result.stderr.strip()[:600])
    return result.stdout

def parse_rows(output):
    rows={}
    for line in output.splitlines():
        if not line:
            continue
        key,separator,size=line.partition("|")
        if separator!="|" or not KEY_RX.fullmatch(key) or not size.isdecimal() or not (0<int(size)<=5*1024*1024) or key in rows:
            raise RuntimeError("Unexpected media candidate output; stopped.")
        rows[key]=int(size)
    return rows

def candidate_cte(approved=False):
    approval = 'JOIN gc_approved a ON a.key=m."storageKey" AND a.size=m."sizeBytes"' if approved else ""
    # Scan all translation states/locales and settings, including links or plain
    # text containing a key. The conservative false positive is retention.
    return f"""
WITH pool AS MATERIALIZED (
 SELECT m.id, m."storageKey", m."sizeBytes", m."createdAt"
 FROM "MediaAsset" m {approval}
 WHERE m."deletedAt" IS NULL AND m."createdAt"<now()-interval '7 days'
   AND m."sizeBytes" BETWEEN 1 AND 5242880 AND m."storageKey" ~* '^{KEY}$'
   AND NOT EXISTS (SELECT 1 FROM "Post" p WHERE p."featuredImageId"=m.id)
), refs AS MATERIALIZED (
 SELECT DISTINCT lower(r.hits[1]) AS key
 FROM (
   SELECT concat_ws(' ',t."contentJson"::text,t.sources::text,t.title,t.slug,t.excerpt,t."seoTitle",t."metaDescription") AS body FROM "PostTranslation" t
   UNION ALL SELECT s.value::text FROM "SiteSetting" s
 ) docs CROSS JOIN LATERAL regexp_matches(docs.body,'({KEY})','gi') AS r(hits)
 WHERE EXISTS (SELECT 1 FROM pool)
), eligible AS (
 SELECT p.id,p."storageKey",p."sizeBytes" FROM pool p
 WHERE NOT EXISTS (SELECT 1 FROM refs r WHERE r.key=lower(p."storageKey"))
 ORDER BY p."createdAt",p.id LIMIT {MAX_BATCH}
)
"""

def candidates(container,database):
    sql="BEGIN READ ONLY; SET LOCAL statement_timeout='8s';\n"+candidate_cte()+"""
SELECT "storageKey","sizeBytes" FROM eligible;
COMMIT;
"""
    return parse_rows(run_psql(container,database,sql))

def latest_backup(backup_dir):
    root=backup_dir/"snapshots"
    if not root.is_dir() or root.is_symlink():
        return None
    now=dt.datetime.now(dt.timezone.utc)
    for p in sorted(root.iterdir(),reverse=True):
        if not STAMP_RX.fullmatch(p.name) or not p.is_dir() or p.is_symlink():
            continue
        stamp=dt.datetime.strptime(p.name,"%Y%m%d-%H%M%S").replace(tzinfo=dt.timezone.utc)
        if not dt.timedelta(0) <= now-stamp <= dt.timedelta(hours=3):
            continue
        if (p/"media").is_dir() and not (p/"media").is_symlink() and all(is_regular(p/f) for f in ("SHA256SUMS","database.dump")):
            return p
    return None

def is_regular(p):
    try:
        return stat.S_ISREG(p.lstat().st_mode)
    except OSError:
        return False

def digest(p):
    with p.open("rb") as f:
        return hashlib.file_digest(f,"sha256").hexdigest()

def file_identity(p):
    s=p.lstat()
    if not stat.S_ISREG(s.st_mode):
        raise ValueError("Non-regular file")
    return s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns,s.st_ctime_ns

def approved_files(rows,media_dir,snapshot):
    expected={}
    dump_hash=None
    with (snapshot/"SHA256SUMS").open(encoding="utf-8") as f:
        for line in f:
            dump=re.fullmatch(r"([0-9a-f]{64})  database\.dump\n?",line)
            if dump:
                dump_hash=dump[1]
            m=re.fullmatch(r"([0-9a-f]{64})  media/(.+)\n?",line)
            if m and m[2] in rows:
                expected[m[2]]=m[1]
    if dump_hash is None or digest(snapshot/"database.dump")!=dump_hash:
        print("Backup database checksum failed; skipped.")
        return {}
    approved={}
    for key,size in rows.items():
        try:
            live=media_dir/key
            backup=snapshot/"media"/key
            a,b=file_identity(live),file_identity(backup)
            if a[2]==b[2]==size and a[:2]!=b[:2] and key in expected and digest(backup)==expected[key] and digest(live)==expected[key] and file_identity(live)==a:
                approved[key]=a
        except (OSError,ValueError):
            continue
    return approved

def delete_rows(container,database,approved):
    # The result is acted upon only after psql confirms COMMIT succeeded.
    # The same transaction rechecks every reference under exclusive advisory
    # lock and SHARE locks (also block direct article-table writes mid-scan).
    records="".join(f"{key}\t{identity[2]}\n" for key,identity in approved.items())
    sql=f"""
BEGIN;
SET LOCAL statement_timeout='3s';
SET LOCAL lock_timeout='1s';
DO $$ BEGIN
 IF NOT pg_try_advisory_xact_lock({LOCK_NAMESPACE},{LOCK_KEY}) THEN
   RAISE EXCEPTION 'Asakai retention busy';
 END IF;
END $$;
LOCK TABLE "Post", "PostTranslation", "SiteSetting" IN SHARE MODE NOWAIT;
CREATE TEMP TABLE gc_approved(key text PRIMARY KEY,size integer) ON COMMIT DROP;
COPY gc_approved(key,size) FROM stdin;
{records}\\.
""" + candidate_cte(True) + """
DELETE FROM "MediaAsset" m USING eligible e WHERE m.id=e.id
RETURNING m."storageKey",m."sizeBytes";
COMMIT;
"""
    return parse_rows(run_psql(container,database,sql))

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply",action="store_true",help="Delete only eligible, verified, backed-up files")
    parser.add_argument("--drill-root",type=Path,help="Separate test database and scratch files only")
    args=parser.parse_args()
    if args.drill_root:
        d=args.drill_root
        if not re.fullmatch(r"/var/tmp/asakai-media-gc-drill\.[A-Za-z0-9]+",str(d)) or not d.is_dir() or d.is_symlink():
            parser.error("invalid drill root")
        container,database="asakai-media-gc-test-db","asakai_gc_test"
        media_dir,backup_dir,lock_path=d/"media",d/"backups",d/"gc.lock"
    else:
        container,database="homeserver-postgres","asakai_media"
        media_dir=Path("/srv/asakai-media-storage")
        backup_dir=Path("/srv/asakai-media-backups")
        lock_path=Path("/run/lock/asakai-media-backup.lock")

    if not media_dir.is_dir() or media_dir.is_symlink() or not backup_dir.is_dir() or backup_dir.is_symlink():
        raise RuntimeError("Invalid storage or backup root.")
    rows=candidates(container,database)
    print(f"Eligible assets older than 7 days: {len(rows)}, {sum(rows.values())} bytes (batch limit {MAX_BATCH}).",flush=True)
    if not args.apply or not rows:
        print("No deletion performed.")
        return
    # If a deployment rolls back to code without transactional reference
    # validation, do not run this destructive task.
    if not args.drill_root:
        status=subprocess.run(["docker","inspect","asakai-media-web","--format",'{{index .Config.Labels "com.asakai.media-retention-contract"}} {{.State.Health.Status}}'],capture_output=True,text=True,timeout=10)
        if status.returncode or status.stdout.strip()!="1 healthy":
            print("Compatible healthy backend not running; skipped.")
            return
    with lock_path.open("a") as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            print("Backup or retention already running; skipped.")
            return
        snapshot=latest_backup(backup_dir)
        if snapshot is None:
            print("No complete backup within 3 hours; skipped.")
            return
        approved=approved_files(rows,media_dir,snapshot)
        print(f"Backed-up and checksum-verified candidates: {len(approved)}.")
        if not approved:
            return
        try:
            deleted=delete_rows(container,database,approved)
        except BlockingIOError as e:
            print(e);return
        if any(key not in approved or approved[key][2]!=size for key,size in deleted.items()):
            raise RuntimeError("Unexpected committed rows; no file deletion attempted.")
        reclaimed=unlinked=0
        for key,size in deleted.items():
            p=media_dir/key
            try:
                if file_identity(p)!=approved[key]:
                    continue
                p.unlink()
                unlinked+=1;reclaimed+=size
            except (OSError,ValueError):
                continue
        print(f"DB rows deleted: {len(deleted)}; files unlinked: {unlinked}; reclaimed {reclaimed} bytes.")
        if unlinked!=len(deleted):
            # Leftover unregistered files are safer than missing active files.
            raise RuntimeError("Some committed deletions left unregistered files; manual audit required.")

if __name__=="__main__":
    try:
        main()
    except (RuntimeError, subprocess.TimeoutExpired, OSError) as exc:
        print(f"Retention stopped: {exc}",file=sys.stderr)
        sys.exit(1)
