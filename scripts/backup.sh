#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

BACKUP_DIR="/srv/asakai-media-backups"
MEDIA_DIR="/srv/asakai-media-storage"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
LOCK_FILE="/run/lock/asakai-media-backup.lock"

mkdir -p "$BACKUP_DIR"
chmod 0700 "$BACKUP_DIR"
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "Another Asakai Media backup is already running; skipping."
  exit 0
fi

FREE_KB="$(df -Pk /srv | awk 'NR==2 {print $4}')"
if [[ -z "$FREE_KB" || "$FREE_KB" -lt 2097152 ]]; then
  echo "Backup aborted: less than 2 GiB free on /srv."
  exit 1
fi

DB_FINAL="$BACKUP_DIR/asakai_media-$STAMP.dump"
MEDIA_FINAL="$BACKUP_DIR/asakai-media-storage-$STAMP.tar.gz"
DB_TMP="$DB_FINAL.tmp"
MEDIA_TMP="$MEDIA_FINAL.tmp"
cleanup() { rm -f "$DB_TMP" "$MEDIA_TMP"; }
trap cleanup EXIT

docker exec homeserver-postgres sh -lc 'pg_dump -U "$POSTGRES_USER" -d asakai_media -Fc' > "$DB_TMP"
docker run --rm -v "$BACKUP_DIR:/backups:ro" postgres:17-alpine pg_restore --list "/backups/$(basename "$DB_TMP")" >/dev/null

tar -czf "$MEDIA_TMP" -C "$MEDIA_DIR" .
tar -tzf "$MEDIA_TMP" >/dev/null

chmod 0600 "$DB_TMP" "$MEDIA_TMP"
mv "$DB_TMP" "$DB_FINAL"
mv "$MEDIA_TMP" "$MEDIA_FINAL"

find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'asakai_media-*.dump' -o -name 'asakai-media-storage-*.tar.gz' \) -mtime +14 -delete

echo "Asakai Media backup completed: $DB_FINAL and $MEDIA_FINAL"
