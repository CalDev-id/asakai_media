# Security Notes — Asakai Media

## Phase 3 — Database status

- PostgreSQL database asakai_media uses a dedicated non-superuser role asakai_media_app.
- The role cannot create databases, roles, or act as a superuser.
- Database credentials are stored outside the repository in /etc/asakai-media/asakai.env (root:root, mode 0600).
- The Docker Compose service receives the protected env file and joins only the existing homeserver-db network.
- Public pages read only translations with PUBLISHED status and exclude soft-deleted posts.
- Search input is capped at 100 characters.
- Article content is rendered as structured text; arbitrary HTML is not injected.
- External source links are restricted to HTTP/HTTPS URLs.
- Media storage is outside the application repository at /srv/asakai-media-storage.
- Better Auth 1.7.30 is integrated with the existing Prisma/PostgreSQL schema.
- Public sign-up is disabled in the runtime configuration.
- Admin pages validate the session server-side and require role SUPER_ADMIN with disabledAt unset.
- Email/password login requires at least 8 characters; sign-in is limited to five attempts per 15 minutes per rate-limit key.
- Session records are database-backed, expire after seven days, and Better Auth cookie caching is disabled.
- Cookies use HttpOnly and SameSite=Lax; the Secure flag is enabled when BETTER_AUTH_URL uses HTTPS. Current loopback-only HTTP staging keeps Secure off; public production must use HTTPS.
- BETTER_AUTH_SECRET and DATABASE_URL are stored outside the repository in /etc/asakai-media/asakai.env (root:root, mode 0600).
- The initial Super Admin was created and its password was subsequently reset through the interactive Better Auth-compatible reset script.
- MFA/2FA is intentionally deferred for the initial MVP; revisit before public production exposure.
- Global response headers include nosniff, frame denial, strict-origin referrer policy, and a restrictive Permissions-Policy. Admin HTML and authentication API responses are marked no-store.
- Media upload is Super Admin-only, limited to JPEG/PNG/WebP/AVIF, maximum 5 MB, and checked by file signature. SVG and arbitrary file types are rejected.
- Media storage uses random UUID filenames in the persistent /data/media mount; public reads require a matching non-deleted MediaAsset record.
- Media removal is soft-delete only and is blocked while an article references the asset; the physical file is retained for recovery.
- The Compose port is loopback-only (127.0.0.1:3004); the application is running but is not reverse-proxied or publicly exposed.

## Dependency security

The Prisma 7.10.1 dependency tree pins Effect 3.20.0, which is affected by GHSA-7589-6fvf-x4pw. A tested npm override pins Effect 3.22.1, the patched release. The current npm audit reports zero vulnerabilities.

## Public-launch checklist

- [x] Server-side authentication and Super Admin authorization on admin pages and mutation actions.
- [x] Better Auth password hashing, database sessions, login rate limiting, and trusted-origin checks.
- [x] Input validation, allow-listed rich-text rendering, upload signature validation, and baseline security headers.
- [ ] Verify the owner's real login/logout from the browser; isolated temporary-admin login and protected-route checks passed.
- [ ] Configure HTTPS and the production origin before public exposure; confirm Secure cookies and HSTS at the reverse proxy.
- [ ] Finalize the privacy notice based on actual hosting, logs, analytics, cookies, and contact configuration.
- [x] Run isolated authentication, protected-route, media-upload, article-database, and category-database acceptance checks.
- [x] Create a PostgreSQL custom-format backup and successfully restore it into a disposable database with matching core table counts.
- [x] Schedule daily local database/media backups at 02:40 WIB (19:40 UTC; host timezone is UTC) with 14-day retention and 7-day log rotation.
- [ ] Configure an off-host backup destination and test recovery from it.
- [ ] Review MFA/2FA before production exposure; it is intentionally excluded from the MVP.
