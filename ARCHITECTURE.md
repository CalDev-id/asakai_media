# Architecture — Asakai Media

## Current implementation — Phase 3 complete, Phase 4A in progress

- Next.js App Router with TypeScript.
- Locale segment supports Indonesian and English.
- Public shell, navigation, footer, and responsive editorial layout.
- Homepage, news listing, five category pages, article detail, search, about, contact, privacy policy, and editorial policy.
- PostgreSQL 17 database asakai_media with dedicated non-superuser role asakai_media_app.
- Prisma ORM 7.10.1 with PostgreSQL driver adapter and a five-connection application pool target.
- Schema and migration cover Super Admin authentication/session tables, posts, localized post content, categories, tags, media assets, site settings, and audit logs.
- Five categories and ten category translations are seeded.
- Public read layer queries published database content. When a locale has no published posts, it falls back to clearly labelled static sample articles. Once published database content exists for that locale, the sample fallback is suppressed.
- Persistent media directory: /srv/asakai-media-storage, mounted at /data/media in the application container.
- Better Auth 1.7.30 handles email/password authentication using the Prisma adapter.
- Runtime sign-up is disabled; the one-time bootstrap script creates only the first Super Admin.
- The /admin/login route is separate from the protected /admin route group and is not linked from public navigation.
- Protected admin pages validate the database session and Super Admin role on the server.
- Article create/read/update/soft-delete actions and protected admin pages are implemented.
- Editors can assign a Media Library asset as the featured image; public cards, article headers, and social metadata use that image.
- Localized SEO title and meta description fields feed each article page's metadata.
- Bilingual Tiptap editor stores JSON documents; public rendering uses an allow-listed React renderer, never raw HTML.
- Media Library validates raster file signatures, stores random UUID filenames in the persistent volume, and serves only database-registered non-deleted assets.
- Category management and real-account end-to-end acceptance remain in Phase 4.
- Production output uses Next.js standalone mode.
- Compose is configured to bind only to 127.0.0.1:3004 and join homeserver-db.

## Planned architecture

- First Super Admin bootstrap and successful login/logout acceptance tests remain in Phase 4.
- Protected server-side admin routes and article/category CRUD in Phase 4.
- Tiptap editor and validated media uploads in Phase 4.
- Localized metadata, canonical/hreflang, sitemap, RSS, and structured data in Phase 5.

The staging app container is running on 127.0.0.1:3004 only. No reverse-proxy or public tunnel route has been enabled.
