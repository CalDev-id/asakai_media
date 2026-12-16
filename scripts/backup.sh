#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
export LC_ALL=C

BACKUP_DIR="/srv/asakai-media-backups"
MEDIA_DIR="/srv/asakai-media-storage"
LOCK_FILE="/run/lock/asakai-media-backup.lock"
RETENTION_DAYS=14

# An explicitly isolated scratch location for recovery drills, never a live restore.
if (( $# != 0 )); then
  if [[ $# != 2 || "$1" != "--drill-root" || ! "$2" =~ ^/var/tmp/asakai-backup-drill\.[A-Za-z0-9]+$ || ! -d "$2" || -L "$2" ]]; then
    echo "Usage: backup.sh [--drill-root /var/tmp/asakai-backup-drill.XXXXXX]" >&2
    exit 2
  fi
  BACKUP_DIR="$2/backups"
  MEDIA_DIR="$2/media"
fi
[[ -d "$MEDIA_DIR" && ! -L "$MEDIA_DIR" && ! -L "$BACKUP_DIR" ]]
STAMP="$(date -u +%Y%m%d-%H%M%S)"
SNAPSHOT_ROOT="$BACKUP_DIR/snapshots"
[[ ! -L "$SNAPSHOT_ROOT" ]]
mkdir -p -m 0700 "$BACKUP_DIR" "$SNAPSHOT_ROOT"
chmod 0700 "$BACKUP_DIR" "$SNAPSHOT_ROOT"

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "Another Asakai Media backup is already running; skipping."
  exit 0
fi
FREE_KB="$(df -Pk "$BACKUP_DIR" | awk 'NR==2 {print $4}')"
if [[ -z "$FREE_KB" || "$FREE_KB" -lt 2097152 ]]; then
  echo "Backup aborted: less than 2 GiB free." >&2
  exit 1
fi

# Only fully published directories are eligible as link sources or for retention.
complete_snapshots() {
  local name dir
  while IFS= read -r name; do
    [[ "$name" =~ ^[0-9]{8}-[0-9]{6}$ ]] || continue
    dir="$SNAPSHOT_ROOT/$name"
    [[ -d "$dir" && ! -L "$dir" && -d "$dir/media" && ! -L "$dir/media" &&
       -f "$dir/database.dump" && ! -L "$dir/database.dump" &&
       -f "$dir/SHA256SUMS" && ! -L "$dir/SHA256SUMS" ]] || continue
    printf '%s\n' "$name"
  done < <(find "$SNAPSHOT_ROOT" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort)
}
mapfile -t previous_snapshots < <(complete_snapshots)
FINAL="$SNAPSHOT_ROOT/$STAMP"
[[ ! -e "$FINAL" && ! -L "$FINAL" ]] || { echo "Backup timestamp collision." >&2; exit 1; }
STAGE="$(mktemp -d "$SNAPSHOT_ROOT/.incomplete-$STAMP.XXXXXX")"
cleanup() { [[ ! -d "$STAGE" ]] || rm -rf --one-file-system -- "$STAGE"; }
trap cleanup EXIT

# Dump first. New uploads after this dump may appear as harmless extra files.
# Missing files referred to by the actual dump must abort the new snapshot.
docker exec homeserver-postgres sh -lc 'pg_dump -U "$POSTGRES_USER" -d asakai_media -Fc' > "$STAGE/database.dump"
[[ -s "$STAGE/database.dump" ]]
chmod 0600 "$STAGE/database.dump"
restore_cmd=(docker run --rm --network none --memory 256m --cpus 0.5 -v "$STAGE:/backups:ro" postgres:17-alpine pg_restore)
"${restore_cmd[@]}" --list /backups/database.dump >/dev/null

mkdir "$STAGE/media"
link_opts=()
if (( ${#previous_snapshots[@]} > 0 )); then
  previous="${previous_snapshots[${#previous_snapshots[@]}-1]}"
  link_opts=(--link-dest="$SNAPSHOT_ROOT/$previous/media")
  echo "Linking unchanged media from $previous."
fi
# No in-place writes and no hard links to live media. --checksum also catches
# same-size/same-mtime replacements. Flat UUID media directory; never follow
# symlinks or copy devices. A failed rsync leaves older snapshots untouched.
rsync -a --numeric-ids --checksum --no-links --no-devices --no-specials --exclude='*/' \
  --stats "${link_opts[@]}" "$MEDIA_DIR/" "$STAGE/media/"

# Validate against COPY rows from the dump, not against a later/live SQL query.
# PostgreSQL text COPY escapes embedded tabs/newlines; raw tabs delimit columns.
# Only non-deleted assets are required. No private row contents are printed.
validator="$(cat <<'PY'
import os, re, stat, sys
from pathlib import Path
root = Path(sys.argv[1])
prefix = 'COPY public."MediaAsset" ('
columns = None
seen = finished = False
count = total = 0
for raw in sys.stdin:
    line = raw.rstrip("\n")
    if not seen and line.startswith(prefix) and line.endswith(") FROM stdin;"):
        columns = [c.strip().strip('"') for c in line[len(prefix):-len(") FROM stdin;")].split(",")]
        required = ["storageKey","sizeBytes","deletedAt"]
        if any(c not in columns for c in required):
            raise SystemExit("MediaAsset backup schema cannot be validated.")
        indices = [columns.index(c) for c in required]
        seen = True
        continue
    if not seen or finished:
        continue
    if line == r"\.":
        finished = True
        continue
    fields = line.split("\t")
    if len(fields) != len(columns):
        raise SystemExit("Invalid MediaAsset COPY row.")
    key, size, deleted = (fields[i] for i in indices)
    if deleted != r"\N":
        continue
    if not re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp|avif)", key, re.IGNORECASE):
        raise SystemExit("Invalid active media key in dump.")
    try:
        info = (root / key).lstat()
        expected = int(size)
    except (OSError, ValueError):
        raise SystemExit("Active media file missing from backup or invalid size.")
    if not stat.S_ISREG(info.st_mode) or expected <= 0 or info.st_size != expected:
        raise SystemExit("Active media backup size/type mismatch.")
    count += 1
    total += expected
if not seen or not finished:
    raise SystemExit("MediaAsset COPY data missing from database dump.")
print(f"Validated {count} active MediaAsset rows against copied files ({total} bytes).")
PY
)"
"${restore_cmd[@]}" --data-only --table=MediaAsset -f - /backups/database.dump | python3 -c "$validator" "$STAGE/media"

(
  cd "$STAGE"
  find database.dump media -type f -print0 | sort -z | xargs -0 -r sha256sum > SHA256SUMS
  chmod 0600 SHA256SUMS
  sha256sum --check --strict --quiet SHA256SUMS
)
# Same filesystem: directory becomes visible as one verified snapshot.
mv -T -- "$STAGE" "$FINAL"
echo "Asakai Media incremental snapshot complete: $FINAL"

# Keep at least the two newest complete snapshots even if old. Unrecognized
# names, incomplete directories, and recovery/manual archives are untouched.
mapfile -t snapshots < <(complete_snapshots)
cutoff="$(date -u -d "$RETENTION_DAYS days ago" +%Y%m%d-%H%M%S)"
for (( i=0; i+2<${#snapshots[@]}; i++ )); do
  name="${snapshots[i]}"
  if [[ "$name" < "$cutoff" ]]; then
    rm -rf --one-file-system -- "$SNAPSHOT_ROOT/$name"
    echo "Expired incremental snapshot: $name"
  fi
done
# Legacy full backup retention: after two new verified checkpoints exist,
# continue the pre-existing 14-day policy for generated files only.
if (( ${#snapshots[@]} >= 2 )); then
  while IFS= read -r -d '' legacy; do
    name="${legacy##*/}"
    if [[ "$name" =~ ^asakai_media-[0-9]{8}-[0-9]{6}\.dump$ ||
          "$name" =~ ^asakai-media-storage-[0-9]{8}-[0-9]{6}\.tar\.gz$ ||
          "$name" =~ ^asakai-backup-[0-9]{8}-[0-9]{6}\.sha256$ ]]; then
      rm -f -- "$legacy"
    fi
  done < <(find "$BACKUP_DIR" -maxdepth 1 -type f -mtime +14 -print0)
fi
