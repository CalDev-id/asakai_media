# Backup and Restore

## Data locations

- PostgreSQL: database asakai_media in homeserver-postgres.
- Persistent media: /srv/asakai-media-storage.
- Protected environment: /etc/asakai-media/asakai.env (root-only, 0600).
- Local backups: /srv/asakai-media-backups (root-only, 0700).

## Automated local backup

- systemd timer asakai-media-backup.timer: daily 19:30 WIB (12:30 UTC), with up to 3 minutes randomized delay and Persistent=true for missed runs. The obsolete 02:40 WIB cron is disabled.
- Service: asakai-media-backup.service; root-owned executable /usr/local/sbin/asakai-media-backup, installed from scripts/backup.sh. After reviewed script changes, reinstall with root ownership and mode 0750; do not execute a user-writable repository script as root via the timer.
- Each incremental snapshot is a self-contained directory `/srv/asakai-media-backups/snapshots/YYYYMMDD-HHMMSS/` with `database.dump`, `media/`, and `SHA256SUMS`. PostgreSQL still receives a full custom-format dump daily.
- Unchanged media files are hard-linked **from the previous backup**, not from the live directory. New/changed files are copied independently. Files are never updated in place; each snapshot can be restored independently, even when older snapshots expire. Do not modify files inside backup snapshots, since several snapshots can share one inode. Use normal copies when restoring.
- The backup validates the dump's actual active media keys and byte sizes, verifies SHA-256 of all copied files and the dump, then atomically publishes the new directory. Failures leave previous snapshots in place. It uses rsync checksum comparison rather than recompressing the media library; this saves disk space and avoids gzip work but still reads the media files for verification.
- Existing `asakai_media-*.dump` / `asakai-media-storage-*.tar.gz` / `asakai-backup-*.sha256` sets remain restorable and are not migrated or overwritten.
- Local retention: complete snapshots older than 14 days, preserving at least the two newest. Legacy generated full backups continue the previous 14-day policy only after two incremental snapshots exist; named manual recovery snapshots and unrecognized files are excluded. Minimum free space: 2 GiB. The existing lock prevents concurrent runs. Future media garbage collection must coordinate with this lock and preserve references in the dump.
- Logs: /var/log/asakai-media-backup.log and systemd journal.

## Restore validation

A disposable PostgreSQL 17 instance is used for restore drills, with no connection to production. Restore the dump with pg_restore --no-owner --no-acl --exit-on-error. Verify migrations, table counts, all active media keys and expected byte lengths against the snapshot. In a temporary restore location, copy media normally (not with hard links), or extract the legacy archive, and compare image checksums. Do not restore over the live database or media directory during a drill.

## Recovery procedure

1. Select a complete incremental snapshot directory and run `cd /srv/asakai-media-backups/snapshots/YYYYMMDD-HHMMSS && sha256sum --check --strict SHA256SUMS`. For a legacy set, run `sha256sum --check --strict asakai-backup-<UTC stamp>.sha256` from the backup directory; older pre-manifest sets require independent verification. Never restore a partial or mismatched set.
2. Preserve current database and media, then stop only Asakai Media web before switching application data.
3. Restore into a new empty database with pg_restore --no-owner --exit-on-error; provision the application role and permissions. Validate migrations against the chosen code revision.
4. Copy `media/` to a separate directory with `cp -a SOURCE/media/. DEST/` (do not hard-link to a backup), or inspect archive paths and extract the legacy archive. Validate references, ownership (container UID 1001), and permissions before switching; keep the old directory intact.
5. Recover protected environment and database credentials securely, outside Git and unencrypted archive files.
6. Start only Asakai Media web and verify health, login, article CRUD, public pages, sitemap and images. Roll back the switch if validation fails.

## Remaining disaster recovery work

Local data and backups share a physical disk. Disk/NUC loss is not covered. Configure a separate encrypted off-host copy, including secure credential recovery, and test recovery from it. Daily backups imply a nominal RPO of up to 24 hours when the job runs successfully; measured isolated database restoration is not a full-service recovery time.

## Recovery drill

The script supports `--drill-root /var/tmp/asakai-backup-drill.XXXXXX` with a separately copied `media/` directory. It reads the production database with pg_dump but only writes backups below that scratch root. Never use live media as a writable drill target. Retention and hard-link independence can be tested entirely inside scratch storage.
