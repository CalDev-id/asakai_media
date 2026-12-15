# TODO — Asakai Media V1

- [x] Phase 0: environment audit
- [x] Phase 1: foundation, layouts, design tokens, Docker build
- [x] Phase 2: bilingual public website, article pages, categories, search, static pages
- [x] Phase 3: database, migrations, category seed, Prisma data layer, CRUD verification, bilingual reads, persistent media storage
- [x] Phase 4: Super Admin authentication, protected dashboard, article/category CRUD, editor, media library (implementation and isolated server-side tests complete; owner browser acceptance pending)
  - [x] Integrate Better Auth with Prisma and PostgreSQL
  - [x] Disable public sign-up and add server-side Super Admin guards
  - [x] Add private admin login page, session controls, and logout
  - [x] Add one-time interactive first-admin bootstrap script
  - [x] Bootstrap the real Super Admin account and verify the owner's browser login and logout.
  - [x] Implement article create/read/update/soft-delete server actions and admin pages; CMS now publishes immediately with no draft workflow
  - [x] Add bilingual Tiptap editor, SEO fields, source references, safe content renderer, and direct image upload for featured/body images
  - [x] Add protected Media Library, validated image uploads, and persistent file serving
  - [x] Implement bilingual category name/description management for the five seeded categories (fixed internal keys)
  - [x] Verify authenticated admin routes with a temporary Super Admin created through Better Auth; test account and session cleaned up
  - [x] Verify real-owner CMS form persistence and featured-image assignment; temporary test article subsequently soft-deleted after owner chose direct publishing
  - [x] Historical isolated verification of featured-image assignment from Media Library (the selection workflow was subsequently removed by product decision).
  - [x] Verify authenticated media upload, persistent image serving, and unauthenticated upload rejection
  - [x] Verify bilingual article create/update/soft-delete database transaction and rollback
  - [x] Verify category translation update transaction and rollback
  - [~] Verify article/category server actions through the actual admin UI: real-owner login, direct publishing, and category-save verified; article edit/update and delete-button browser acceptance remain
  - [ ] Owner browser acceptance: new article cover upload and read-only Media Library audit.
- [ ] Phase 5: SEO, security audit, backup/restore, production preparation
  - [x] Add robots.txt rules excluding admin/API paths
  - [x] Add sitemap.xml generation for public routes and published database articles; disabled until HTTPS site URL is configured
- [~] Phase 6: initial resource benchmark completed; final owner acceptance tests remain

## Important guardrails

- Keep the application origin loopback-only (127.0.0.1:3004); public access is only through the existing Cloudflare Tunnel. Do not bind the application port to a public interface.
- Use migrations for all production schema changes.
- Keep database credentials outside the repository.
- Do not publish sample content as real-world news.
- Finalize contact details and privacy policy against the actual production configuration before launch.

## Operations and release preparation
- [x] Daily PostgreSQL and media backup script with dump/archive validation and 14-day retention.
- [x] Verify the systemd-triggered backup service succeeds and the latest pair contains a valid PostgreSQL dump plus all six media files.
- [x] Schedule daily backup at 19:30 WIB (12:30 UTC) with a persistent systemd timer and up to 3 minutes of randomized delay; log to /var/log/asakai-media-backup.log with 7 daily rotations.
- [x] Restore drill passed in an isolated PostgreSQL 17 container: database restored successfully (5 categories, 4 media records, 2 posts, 2 translations); media archive extracted all 6 stored files.
- [~] Encrypted off-host backup deferred by owner; GitHub protects source code only, not PostgreSQL/media. Local backup/restore remains active.
- [x] Set up local Git repository, private GitHub remote, and push the initial main branch.
- [x] Configure the temporary staging hostname through the existing Cloudflare Tunnel (historical; retired after cutover).
- [x] Add media-api.asakai.id to the existing tunnel and verify the API/asset origin.
- [x] Switch the Vercel API origin and Better Auth runtime base URL to media-api.asakai.id.
- [x] Retire media.asakai.id and asakaimedia.caldev.my.id Published Application routes and DNS records; retain media-api.asakai.id only.
- [x] Owner browser login/logout acceptance; logout correctly redirects to /admin/login.
- [ ] Owner browser acceptance for article edit/update and soft-delete button.
- [ ] Complete production privacy/content/legal review before public launch.
- [x] Correct project documentation to /home/caldev/projects/asakai_media; retain /srv/asakai-media as a compatibility symlink.

  - [x] Verify public rendering for temporary Indonesian and English PUBLISHED translations (both HTTP 200, expected titles/body and featured image HTTP 200); test data restored to original Indonesian DRAFT state and temporary scripts removed. Note: this validated the public read/render path using controlled DB fixtures, not the authenticated admin publish action.

## Editorial workflow decision

- Direct publishing only: saving a new or edited article publishes it immediately. The admin editor has no Draft or Archived selector. Indonesian title, excerpt, and body are required; English translation is optional. Each new article must upload a new featured image in its editor; editing keeps the currently attached image unless a replacement is uploaded. Inline images are uploaded from the rich-text toolbar. Media Library is a read-only audit inventory and cannot be used to select, upload, or delete images.
- The previous temporary CMS test article was soft-deleted; no active draft should remain.

## Direct publishing follow-up

- [x] Keep a single publish button in the article editor.
- [x] Surface server validation and database errors next to the editor toolbar; catch client submission failures.
- [x] Map common Prisma slug/relation errors to actionable messages and log unexpected CMS save failures server-side.
- [ ] Owner browser acceptance: create and publish an article after refreshing the editor to load the current Server Action bundle.

## Security and production smoke checks

- [x] Confirm unauthenticated requests to /admin/articles, /admin/categories, and /admin/settings redirect to /admin/login (HTTP 307).
- [x] Confirm public Better Auth email/password sign-up is disabled.
- [x] Confirm unauthenticated media upload is rejected (HTTP 401).
- [x] Confirm public ID/EN homepages, health endpoint, and sitemap return HTTP 200.
- [x] Add metadataBase from NEXT_PUBLIC_SITE_URL with the configured Asakai temporary HTTPS origin as build fallback; Next metadata warning no longer appears.
- [x] Add visible error handling for article soft-delete and admin sign-out client actions.
- [x] Run TypeScript, ESLint, and production Docker build successfully.
- [x] Run full npm audit against the lockfile; zero dependency vulnerabilities reported.
- [x] Scan tracked repository files for credential patterns; no credential files or real secret values found (matches were development placeholder URLs only).
- [x] Verify public and admin-login responses include nosniff, frame denial, referrer policy, and restrictive permissions policy headers.
- [x] Verify the owner-created test article was published through the admin UI, then soft-delete it after owner confirmation; its image remains accessible.
- [x] Owner verified logout returns to /admin/login.
- [x] Owner clicked Save on a category; matching category.update audit log and both locale update timestamps verified in PostgreSQL.
- [ ] Owner browser acceptance remains for article edit/update and soft-delete button.

## Category management scope

- V1 currently supports editing Indonesian/English names and descriptions for five fixed categories (anime, manga, gaming, vtuber, culture). Creating/removing categories is intentionally disabled because the public navigation, route list, and article validation currently use those fixed keys.

## Media Library reliability follow-up

- [x] Add client/server error handling to Media Library soft-delete so DB failures are shown in the UI instead of becoming unhandled client errors.
- [x] Keep media deletion as soft-delete; physical file remains on disk for recovery.
- [x] Prevent deletion of media referenced by a published article's featured image or inline image content.

## Media workflow — owner decision

- [x] New articles require a fresh featured-image upload; server-side validation rejects creation without one.
- [x] Edit form previews only the image already attached to that article and supports replacing it by uploading a new file; no media-library picker.
- [x] Media Library is read-only and audit-only: lists stored assets, file metadata, uploader, and detected article usage.
- [x] Remove standalone Media Library upload, copy-URL, and delete controls; preserve the protected upload API used by article cover and inline-image uploads.

## Phase 6 — baseline captured 11 December 2026

- [x] Run a lightweight 100-request HTTPS benchmark across health, Indonesian/English homepages, news, and admin login (5 concurrent; all 100 returned HTTP 200).
- [x] Capture p50/p95 response times and web/PostgreSQL memory snapshots; see BENCHMARK-BASELINE.md.
- [x] Verify container limits remain 0.75 CPU / 768 MiB RAM for web and 1 CPU / 1 GiB RAM for shared PostgreSQL.
- [x] Recheck unauthenticated admin redirects, media upload HTTP 401, and admin security headers.
- [ ] Final owner browser acceptance for image upload, create/publish, edit/update, and soft-delete.
- [ ] Revisit longer soak/load testing only if real usage requires it.

## Staging search-indexing gate

- [x] Disable search indexing by default for the staging build and runtime.
- [x] Add an explicit ASAKAI_INDEXING_ENABLED launch switch for page metadata, response headers, robots.txt sitemap discovery, and sitemap contents.
- [x] Correct the About page copy so it no longer says the CMS workflow is not ready.
- [ ] Keep indexing disabled until the official domain, verified contact details, privacy policy, and editorial content are approved.

## Post-deployment public browser acceptance — 11 December 2026

- [x] Headless Chrome smoke-tested Indonesian and English homepages, news, category, sample article, About, Contact, Privacy, Editorial Policy, and admin login.
- [x] Unauthenticated admin article route redirected to the login page.
- [x] Confirmed the staging deployment returns X-Robots-Tag and page metadata set to noindex/nofollow.
- [x] Confirmed robots.txt does not advertise a sitemap and sitemap.xml is empty while indexing is disabled.
- [x] Verified the About page no longer says the CMS workflow is not ready.
- [x] Article validation helper checks passed for slug normalization, content structure, allowed link/media retention, and oversized-document rejection.
- [x] Confirmed the new deployment is healthy and the daily backup timer remains active.
- [ ] Owner-authenticated browser acceptance: featured/inline image upload, article publish, edit/update, soft-delete, and Media Library read-only audit.
- [ ] Accessibility follow-up: root HTML lang is currently Indonesian on /en routes; the public locale wrapper already carries the correct per-page lang attribute.
