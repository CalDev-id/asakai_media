# Changelog

## 1.0.0-phase4a-auth — 2026-12-10

- Added Better Auth 1.7.30 with the Prisma PostgreSQL adapter.
- Added a separate noindex /admin/login page, protected /admin route group, server-side Super Admin authorization, and logout.
- Disabled public sign-up; added 8-character minimum passwords, a five-attempt/15-minute sign-in rate limit, database sessions, and secure cookie settings.
- Generated BETTER_AUTH_SECRET and stored it with BETTER_AUTH_URL in the root-only environment file outside the repository; secret values are never written to project files.
- Added a one-time interactive bootstrap script that refuses to create another user after the first account exists and reads passwords without echoing them.
- Built and started the loopback-only staging service at 127.0.0.1:3004 with the existing resource limits.
- Verified health and login pages return HTTP 200, unauthenticated /admin redirects to /admin/login, and public sign-up is rejected with HTTP 400.
- The real Super Admin was bootstrapped and the password was reset through the interactive terminal script; owner browser login/logout acceptance remains.

## 1.0.0-phase4b-cms — 2026-12-10

- Added protected article list, create, edit, and soft-delete workflows.
- Added server-side Zod validation, Unicode-safe slug generation, allow-listed Tiptap JSON sanitization, and audit logging.
- Added bilingual WYSIWYG editor with SEO metadata, source references, publication status, and featured-article control.
- Added a safe public renderer for rich-text documents; unsupported nodes, unsafe links, external image sources, and raw HTML are not rendered.
- Added protected Media Library with 5 MB raster image uploads, signature validation, UUID storage names, alt text, captions, attribution, and persistent storage.
- Editors can assign a Media Library asset as the featured image; public cards, article headers, and social metadata use that image.
- Localized SEO title and meta description feed article metadata and Open Graph/Twitter cards.
- Added public image serving only for registered, non-deleted media assets; media soft-delete is blocked while referenced by an article.
- TypeScript, ESLint, and production build pass. Authenticated end-to-end CRUD and upload acceptance remains pending the owner's first Super Admin bootstrap.
- Added global nosniff, frame-denial, Referrer-Policy, and Permissions-Policy headers; admin and auth responses are no-store.
- Secure cookies now follow the configured origin scheme: enabled for HTTPS and disabled only for the isolated loopback HTTP staging URL.
- Rebuilt and redeployed the staging container; health, public routes, admin redirects, upload authorization, media-volume write access, and response headers were rechecked.

## 1.0.0-phase3 — 2026-12-10

- Provisioned dedicated PostgreSQL database asakai_media and restricted role asakai_media_app in the existing PostgreSQL 17.12 container.
- Stored the generated database connection string in a root-only environment file outside the repository.
- Added Prisma ORM 7.10.1, PostgreSQL driver adapter, schema, and initial migration.
- Added authentication/session, post/translation, category/translation, tag, media, site setting, and audit log models.
- Applied the initial migration with prisma migrate deploy.
- Seeded five categories and ten localized category translations idempotently.
- Added database-backed public content reads with clearly labelled sample fallback when a locale has no published posts.
- Added a persistent media storage directory and Compose mount.
- Applied an Effect 3.22.1 dependency override for the Prisma 7.10.1 dependency tree; npm audit reports zero vulnerabilities.
- Verified migration status, idempotent category seeding, Prisma ORM reads and relations, and app-role INSERT/SELECT/UPDATE/DELETE in rollback-only tests.
- Verified Indonesian and English published-content queries, localized category relations, and exclusion of soft-deleted posts.
- Verified persistent media mount read/write/delete permissions using the non-root runtime UID 1001.
- Verified production Compose configuration and HTTP 200 responses for health, Indonesian, English, news, and category routes on the isolated smoke-test port.
- Confirmed test transactions left no user, post, or translation records in the database.

## 1.0.0-phase2 — 2026-12-10

- Added locale-aware Indonesian and English public routes.
- Added homepage, news listing, five category pages, article detail, and server-rendered search.
- Added about, contact, privacy policy, and editorial policy pages in both languages.
- Added five bilingual evergreen editorial preview articles, visibly labelled as sample content and not real-world news.
- Added public navigation, language switcher, footer links, article cards, category cards, and article reading layout.
- Verified 21 HTTP route cases, locale markers, root redirect, search, sample-content disclosures, admin noindex, and absence of public admin navigation.

## 1.0.0-foundation — 2026-12-10

- Created Next.js 16.5.1 App Router foundation with TypeScript.
- Added Tailwind CSS 4.3.3 PostCSS integration and Lucide React.
- Added separate non-sensitive admin placeholder layout.
- Added health endpoint.
- Added standalone multi-stage Dockerfile and loopback-only Compose configuration.
- Verified lint, TypeScript, production build, Docker image build, and local runtime smoke test.

- Added protected bilingual category management for the five existing categories; names and descriptions can be edited in Indonesian and English while stable category keys and URLs remain unchanged.

- Ran isolated staging acceptance checks using a temporary Super Admin: Better Auth login, all protected admin pages, authenticated media upload and image serving, unauthenticated upload rejection, bilingual article database CRUD/soft-delete, and category translation updates. Test data, uploaded file, temporary account, and its sessions were cleaned up; the production Super Admin was not modified.
