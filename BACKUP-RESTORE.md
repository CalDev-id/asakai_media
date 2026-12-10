# Backup and Restore

## Current data locations

- PostgreSQL database: asakai_media in homeserver-postgres.
- Persistent media directory: /srv/asakai-media-storage.
- Protected application environment: /etc/asakai-media/asakai.env.
- Local backup directory: /srv/asakai-media-backups (root-only, mode 0700).

## Automated local backup

- Daily at 02:40 WIB (19:40 UTC; host timezone is UTC).
- PostgreSQL custom-format dump plus compressed media archive.
- Dump readability and archive readability are checked before finalizing each backup.
- Retention: 14 days.
- Backup files are root-only (0600); a run is skipped if another is active or /srv has less than 2 GiB free.
- Log: /var/log/asakai-media-backup.log, rotated daily with seven rotations.
- Script: /srv/asakai-media/scripts/backup.sh.
- Cron: /etc/cron.d/asakai-media-backup.

## Restore validation

On 2026-12-10, the database dump was restored into a disposable PostgreSQL database. Core table counts matched the source database. The media archive was also read successfully. The disposable database was removed afterward.

## Recovery procedure

1. Stop the Asakai Media web container before restoring application data.
2. Create an empty recovery database and restore the selected dump with pg_restore --no-owner --exit-on-error.
3. Extract the matching media archive into /srv/asakai-media-storage while preserving ownership and restrictive permissions.
4. Confirm /etc/asakai-media/asakai.env is present and protected; do not copy it into the repository or backup archive without encryption.
5. Start the web container and verify /api/health, login, public pages, and Media Library.
6. Retain the previous database and media directory until the restored application is accepted.

## Remaining disaster-recovery work

Current backups are on the same physical server/disk and do not protect against server or disk loss. Configure an encrypted off-host backup and test recovery before public production. The environment file and credential recovery procedure must also be stored separately and securely.
