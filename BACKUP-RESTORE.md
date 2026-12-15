# Backup and Restore

## Data locations

- PostgreSQL: database asakai_media in homeserver-postgres.
- Persistent media: /srv/asakai-media-storage.
- Protected environment: /etc/asakai-media/asakai.env (root-only, 0600).
- Local backups: /srv/asakai-media-backups (root-only, 0700).

## Automated local backup

- systemd timer asakai-media-backup.timer: daily 19:30 WIB (12:30 UTC), with up to 3 minutes randomized delay and Persistent=true for missed runs. The obsolete 02:40 WIB cron is disabled.
- Service: asakai-media-backup.service; root-owned executable /usr/local/sbin/asakai-media-backup, installed from scripts/backup.sh. After reviewed script changes, reinstall with root ownership and mode 0750; do not execute a user-writable repository script as root via the timer.
- Each new snapshot consists of a PostgreSQL custom-format dump, matching compressed media archive, and SHA-256 manifest with the same UTC timestamp. The manifest is published last, after archive readability and checksum verification. Select only complete matching sets; older pre-manifest sets require independent verification.
- Local retention: files older than 14 days; manual recovery snapshots are not covered by automatic pruning. Minimum free space: 2 GiB. Lock prevents concurrent runs.
- Logs: /var/log/asakai-media-backup.log and systemd journal.

## Restore validation

A disposable PostgreSQL 17 instance is used for restore drills, with no connection to production. Restore the dump with pg_restore --no-owner --no-acl --exit-on-error. Verify migrations, table counts, all active media keys and expected byte lengths against the archive. Extract into a disposable directory and compare image checksums. Do not restore over the live database or media directory during a drill.

## Recovery procedure

1. Identify a complete matching snapshot; from the backup directory, run sha256sum --check --strict asakai-backup-<UTC stamp>.sha256. Never restore a partial or mismatched pair.
2. Preserve current database and media, then stop only Asakai Media web before switching application data.
3. Restore into a new empty database with pg_restore --no-owner --exit-on-error; provision the application role and permissions. Validate migrations against the chosen code revision.
4. Inspect archive paths; extract into a separate media directory, validate media references, ownership (container UID 1001), and permissions before switching paths. Keep the old directory intact.
5. Recover protected environment and database credentials securely, outside Git and unencrypted archive files.
6. Start only Asakai Media web and verify health, login, article CRUD, public pages, sitemap and images. Roll back the switch if validation fails.

## Remaining disaster recovery work

Local data and backups share a physical disk. Disk/NUC loss is not covered. Configure a separate encrypted off-host copy, including secure credential recovery, and test recovery from it. Daily backups imply a nominal RPO of up to 24 hours when the job runs successfully; measured isolated database restoration is not a full-service recovery time.
