# Deployment — Asakai Media

## Current status

The Compose image has been built and the staging service asakai-media-web is running and healthy on loopback port 3004. It uses the existing PostgreSQL database, non-root UID 1001, a read-only root filesystem, and the configured resource limits.

## Staging configuration

- Project: /srv/asakai-media
- Compose service: web
- Container name: asakai-media-web
- Host binding: 127.0.0.1:3004 to container port 3000
- Database network: existing homeserver-db
- Protected environment file: /etc/asakai-media/asakai.env
- Persistent media directory: /srv/asakai-media-storage mounted at /data/media
- Runtime: Node.js 24, non-root user (UID/GID 1001)
- Resource guardrails: 768 MiB memory, 0.75 CPU, 128 PIDs
- Runtime filesystem: read-only except temporary cache and persistent media mount

Do not add a reverse-proxy or Cloudflare Tunnel route until the first Super Admin bootstrap, successful login/logout acceptance tests, CMS authorization tests, and security review are complete. The service is currently reachable only from the host through 127.0.0.1:3004.


## First administrator setup

Run the one-time bootstrap from an interactive SSH terminal using the command documented in README.md. It prompts for the administrator name and email, then asks for the password twice without echoing it. The command uses /etc/asakai-media/asakai.env and connects to the shared homeserver-db Docker network. It refuses to run if a user already exists.

Staging is available only on the server loopback at http://127.0.0.1:3004. Do not publish this port or add a reverse-proxy route yet. After bootstrap, test login and logout through a local SSH tunnel before approving any public exposure.

## Staging acceptance notes

- A temporary Super Admin was created through Better Auth for isolated acceptance testing, then deleted with its sessions.
- Protected admin pages returned HTTP 200 when authenticated and redirected unauthenticated requests to the admin login page.
- Authenticated image upload returned HTTP 201; the stored image was served successfully and then removed.
- Unauthenticated image upload returned HTTP 401.
- Bilingual article create/update/soft-delete and category translation update were verified inside rollback-only database transactions; no test content was retained.
- Remaining: exercise the actual article/category server actions and media deletion from the admin UI, and verify the owner's own login/logout. Keep staging loopback-only until those checks and the security/backup review are complete.

## Backup and recovery

- Daily backups run at 02:40 WIB (19:40 UTC; host timezone is UTC) (cron schedule 40 2 * * *).
- PostgreSQL is saved in custom format and media storage is saved as a tar.gz archive under /srv/asakai-media-backups.
- Backup directory is root-only (0700); backup files are root-only (0600).
- Each run checks PostgreSQL dump readability and media archive integrity, retains 14 days, and refuses to run with less than 2 GiB free on /srv.
- Log output is written to /var/log/asakai-media-backup.log with seven daily rotations.
- A restore drill on 2026-12-10 restored the dump into a disposable PostgreSQL database and matched core table counts.
- These are local same-disk backups, not disaster recovery. Configure an encrypted off-host copy before public launch.
