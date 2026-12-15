# Asakai Media

Bilingual editorial publication and content management system for anime, manga, gaming, VTubers, and Japanese pop culture.

## Current status

- Phase 0 — Environment audit: completed.
- Phase 1 — Foundation: completed and verified.
- Phase 2 — Public website: completed and verified.
- Phase 3 — Database and data layer: completed and verified.
- Phase 4 — Authentication and CMS: implementation complete; isolated login, protected-route, media upload, and database CRUD checks passed. Owner browser login is verified; logout and final article image/create/edit/delete acceptance remain.
- Phase 5 — Production preparation: the API-domain cutover to media-api.asakai.id is complete and public editorial pages run at asakai.id/media. Local backup/restore is verified; encrypted off-host backup remains deferred, and contact/privacy/content/legal review remains. Public SEO is managed in the separate Asakai.id SEO workstream.
- Phase 6 — Resource benchmark and public browser smoke: initial 100-request HTTPS baseline and public route checks passed; authenticated owner acceptance for article create/edit/delete remains. See BENCHMARK-BASELINE.md.

## Stack

- Next.js App Router 16.5.1
- React 19.3.1 and TypeScript
- Tailwind CSS 4.3.3 with the PostCSS integration
- Lucide React icons
- PostgreSQL 17.12 (shared HomeServer container; dedicated asakai_media database and app role)
- Prisma ORM 7.10.1
- Better Auth 1.7.30
- Tiptap 3.35.2 rich-text editor
- Zod 4.6.7 validation
- Node.js 24 runtime in Docker

## Project location

/home/caldev/projects/asakai_media (legacy compatibility path: /srv/asakai-media)

## Public routes

- / redirects to /id
- /id and /en homepages
- /[locale]/news
- /[locale]/anime, manga, gaming, vtuber, culture
- /[locale]/article/[slug]
- /[locale]/search
- /[locale]/about
- /[locale]/contact
- /[locale]/privacy-policy
- /[locale]/editorial-policy
- Backend legacy admin routes are not public; the active Admin UI is served at https://asakai.id/media/admin
- /admin/articles, /admin/articles/new, /admin/articles/[id]
- /admin/media

## Content preview

Five bilingual evergreen sample articles are currently stored in src/lib/content.ts. Each sample is visibly labelled as sample content and not real-world news. Published content is read from PostgreSQL; clearly labelled sample articles remain as a fallback until real posts are published. In the 2026-12-15 read-only audit, PostgreSQL contained 3 Post records and 3 translations, but all parent posts had deletedAt set; the public Indonesian and English listings therefore use the labelled sample fallback. No database records were changed during recovery. Contact and privacy pages are initial drafts and must be reviewed before public launch.

## Build and checks

Node.js is intentionally not installed on the HomeServer host. Run project commands through the Node 24 Docker image.

The project is version-controlled in the private GitHub repository CalDev-id/asakai_media. The current Compose image is built as asakai-media-web:latest. The NUC API service is running and healthy on 127.0.0.1:3004, loopback-only. The public API hostname is https://media-api.asakai.id through the existing Cloudflare Tunnel; the application port remains loopback-only. The legacy UI hostnames media.asakai.id and asakaimedia.caldev.my.id have been retired from Cloudflare Tunnel and DNS. Only the API hostname remains published. The image includes global security headers and private no-store behavior for admin/auth responses.

## Security notes

- No real credentials belong in this repository.
- .env files are ignored by Git.
- .env.example contains placeholders only.
- Admin login is at https://asakai.id/media/login and is not linked from public navigation.
- Public sign-up is disabled; the admin workspace requires a server-validated Super Admin session.
- The initial Super Admin account is bootstrapped; password reset uses the secure interactive terminal script.
- PostgreSQL is connected through the dedicated asakai_media role.


## First Super Admin

The first administrator must be created from an interactive SSH terminal. The script refuses to create another user once any account exists, and the password is entered without terminal echo.

    sudo docker run --rm -it --user 1000:1000 \
      --network homeserver-db \
      --env-file /etc/asakai-media/asakai.env \
      -v /srv/asakai-media:/app \
      -w /app \
      node:24-bookworm-slim \
      ./node_modules/.bin/tsx scripts/bootstrap-admin.ts

Do not put the password in a command, environment variable, or chat message. Public sign-up remains disabled in the running application.

The Admin sidebar includes a Kategori page for editing Indonesian and English category names/descriptions. The five seeded category keys remain fixed in V1 to preserve existing routes and article relations.

## API deployment URL

- Target API hostname: https://media-api.asakai.id
- The Cloudflare Tunnel public hostname routes to the loopback-only API origin at http://127.0.0.1:3004.
- The public editorial website is hosted at https://asakai.id/media; the backend hostname is not a public CMS website.
- BETTER_AUTH_URL and NEXT_PUBLIC_SITE_URL are configured in /etc/asakai-media/asakai.env; never commit that file.
- Legacy UI hostnames media.asakai.id and asakaimedia.caldev.my.id are retired from Cloudflare Tunnel and DNS. Do not recreate them; media-api.asakai.id is the only published backend hostname.

## Editorial workflow

The CMS uses direct publishing: a successful article submission publishes immediately. Indonesian is required; English is optional. The article form supports direct featured-image upload, and the rich-text toolbar uploads and inserts inline images. There is no draft workflow in the admin UI.

## Resource baseline

The initial lightweight staging benchmark was captured on 11 December 2026: 100 HTTPS requests across five routes, five concurrent, all HTTP 200. Web memory remained below 20% of its 768 MiB container limit in the post-run snapshot. Detailed response percentiles, host/container limits, security checks, and remaining acceptance work are recorded in BENCHMARK-BASELINE.md.

## Search indexing and launch gate

The NUC backend remains non-indexable and is not the public editorial website. Public indexing, canonical URLs, hreflang, and the sitemap are managed by the Vercel frontend at asakai.id. Keep ASAKAI_INDEXING_ENABLED=false on the backend; do not enable indexing on media-api.asakai.id.
