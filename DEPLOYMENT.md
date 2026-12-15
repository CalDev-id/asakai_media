# Deployment — Asakai Media

## Current status

The Compose image has been built and the Asakai Media API service asakai-media-web is running and healthy on loopback port 3004. It uses the existing PostgreSQL database, non-root UID 1001, a read-only root filesystem, and the configured resource limits.

## NUC API configuration

- Project: /home/caldev/projects/asakai_media (legacy compatibility symlink: /srv/asakai-media)
- Compose service: web
- Container name: asakai-media-web
- Host binding: 127.0.0.1:3004 to container port 3000
- Database network: existing homeserver-db
- Protected environment file: /etc/asakai-media/asakai.env
- Persistent media directory: /srv/asakai-media-storage mounted at /data/media
- Runtime: Node.js 24, non-root user (UID/GID 1001)
- Resource guardrails: 768 MiB memory, 0.75 CPU, 128 PIDs
- Runtime filesystem: read-only except temporary cache and persistent media mount

The application origin remains reachable only on the host through 127.0.0.1:3004. Public HTTPS is provided by the existing Cloudflare Tunnel; do not bind the application port to a public interface.


## First administrator setup

The real Super Admin account has been bootstrapped and its password was reset using the interactive terminal script. Public sign-up remains disabled. The owner has accessed the admin workspace through https://asakai.id/media/login; recheck logout during the next authenticated acceptance pass.

The public API hostname is https://media-api.asakai.id via the existing Cloudflare Tunnel. The origin remains loopback-only at http://127.0.0.1:3004; do not publish the host port directly. The legacy UI hostnames media.asakai.id and asakaimedia.caldev.my.id have been removed from the Tunnel and DNS after the Vercel frontend cutover.

## Historical staging acceptance notes

- A temporary Super Admin was created through Better Auth for isolated acceptance testing, then deleted with its sessions.
- Protected admin pages returned HTTP 200 when authenticated and redirected unauthenticated requests to the admin login page.
- Authenticated image upload returned HTTP 201; the stored image was served successfully and then removed.
- Unauthenticated image upload returned HTTP 401.
- Bilingual article create/update/soft-delete and category translation update were verified inside rollback-only database transactions; no test content was retained.
- Remaining: exercise the actual article/category server actions and media deletion from the admin UI, and recheck the owner's logout flow. The public frontend is now on asakai.id/media; complete privacy/content/legal review before expanding the editorial launch.

## Backup and recovery

- Daily backups run at 02:40 WIB (19:40 UTC; host timezone is UTC) (cron schedule 40 19 * * * (host timezone UTC)).
- PostgreSQL is saved in custom format and media storage is saved as a tar.gz archive under /srv/asakai-media-backups.
- Backup directory is root-only (0700); backup files are root-only (0600).
- Each run checks PostgreSQL dump readability and media archive integrity, retains 14 days, and refuses to run with less than 2 GiB free on /srv.
- Log output is written to /var/log/asakai-media-backup.log with seven daily rotations.
- A restore drill on 2026-12-10 restored the dump into a disposable PostgreSQL database and matched core table counts.
- These are local same-disk backups, not disaster recovery. The owner deferred off-host storage for now; GitHub protects source code only, not PostgreSQL or media. Treat loss of the server/disk as a remaining data-loss risk.

## API hostname and public routing

- Target API hostname: https://media-api.asakai.id
- Cloudflare Tunnel origin: http://127.0.0.1:3004 (HTTP on loopback; Cloudflare handles public HTTPS).
- Public editorial pages are served only by Vercel at https://asakai.id/media.
- The backend Proxy redirects legacy UI routes to the new editorial pages while allowing API and media-asset paths.
- BETTER_AUTH_URL=https://media-api.asakai.id and NEXT_PUBLIC_SITE_URL=https://asakai.id are set in /etc/asakai-media/asakai.env after the tunnel hostname is verified.
- The old UI DNS routes have been retired after the API and Vercel cutover. Do not recreate them; keep media-api.asakai.id as the only published backend hostname.

## SEO routes

- https://asakai.id/robots.txt allows crawlers to read noindex login/admin pages and disallows internal /media/api/ endpoints.
- https://asakai.id/sitemap.xml is the sole public sitemap and owns corporate/editorial canonical URLs and bilingual alternates.
- The backend API host remains non-indexable; its robots and sitemap paths redirect to the corporate site.

## Editorial workflow

- The CMS publishes on save; there is no draft workflow in the admin UI.
- Indonesian title, excerpt, and body are required. English translation is optional.
- Featured and inline article images can be uploaded directly through the authenticated media endpoint; files are validated and persisted in the media volume.
