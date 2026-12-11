# Asakai Media — Resource & HTTP Baseline

**Captured:** 11 December 2026
**Environment:** HomeServer staging, HTTPS through the existing Cloudflare Tunnel
**Purpose:** Establish a lightweight V1 baseline; this is not a maximum-capacity or soak test.

## Test method

- 100 GET requests total, 20 per route.
- Five concurrent requests.
- One warm-up request per route was excluded.
- Requests were sent through the public HTTPS staging hostname.
- No database writes or content changes were performed during this benchmark.

## HTTP results

All 100 requests returned HTTP 200; no HTTP 5xx responses or transport errors were observed.

| Route | Requests | p50 | p95 | Maximum |
|---|---:|---:|---:|---:|
| /api/health | 20 | 158.1 ms | 294.4 ms | 312.8 ms |
| /id | 20 | 366.7 ms | 761.3 ms | 901.0 ms |
| /en | 20 | 189.9 ms | 309.0 ms | 529.9 ms |
| /id/news | 20 | 177.9 ms | 434.4 ms | 435.1 ms |
| /admin/login | 20 | 156.1 ms | 209.2 ms | 217.5 ms |

The full 100-request run completed in approximately 4.84 seconds. p95 is interpolated from the 20 samples per route; the small sample size makes these indicative rather than an SLA. Results include Cloudflare Tunnel and network latency; they are not isolated origin-server timings.

## Resource envelope

### HomeServer host

- CPU: Intel Core i5-7260U, 2 cores / 4 logical CPUs.
- RAM: 15 GiB total; approximately 9 GiB available at measurement time.
- Root filesystem: 218 GiB total, 47 GiB used, 160 GiB available (23% used).

### Container limits

| Service | CPU limit | Memory limit | PID limit |
|---|---:|---:|---:|
| Asakai Media web | 0.75 CPU | 768 MiB | 128 |
| Shared PostgreSQL | 1 CPU | 1 GiB | 256 |

### Observed memory

| Service | Before | After |
|---|---:|---:|
| Asakai Media web | 145.9 MiB (19.0%) | 151.8 MiB (19.8%) |
| Shared PostgreSQL | 63.3 MiB (6.2%) | 73.5 MiB (7.2%) |

The post-run memory snapshot remained well below both container limits; web CPU was 0.01% and PostgreSQL CPU was 0.00% in the post-run snapshot. This is a point-in-time observation, not a long-duration memory-leak test.

## Security and database smoke checks

- Unauthenticated requests to /admin, /admin/articles, /admin/articles/new, and /admin/media redirect to /admin/login.
- Unauthenticated POST /api/admin/media returns HTTP 401 on both the local origin and public HTTPS endpoint.
- Admin login responses include X-Content-Type-Options: nosniff, X-Frame-Options: DENY, Referrer-Policy: strict-origin-when-cross-origin, a restrictive Permissions-Policy, and Cache-Control: private, no-store.
- Prisma reports the production schema is up to date.
- Database inspection found five fixed categories, one Super Admin, two soft-deleted test posts, zero active posts, two translations, four media records, and eight audit records. No active article content was modified.
- Daily local backup timer remains enabled; the latest backup pair completed successfully. Encrypted off-host backup remains deferred by owner decision.

## Remaining acceptance work

This baseline does not replace an owner browser acceptance test. The following still needs to be checked in the real admin session:

1. Create and publish an article with a newly uploaded cover.
2. Edit the article and verify the current cover remains unless replaced with a fresh upload.
3. Verify article update and soft-delete from the admin UI.
4. Confirm Media Library shows the image and its usage, without any select/upload/delete controls.

A longer soak test or higher-concurrency load test should only be run if actual usage indicates it is needed.

## Post-deployment public browser and staging-index checks

Captured 11 December 2026 after the staging update:

- Headless Chrome loaded the Indonesian and English homepages, news pages, Anime category, sample article, About, Contact, Privacy Policy, Editorial Policy, and admin login. All tested public routes returned HTTP 200; the unauthenticated admin article route redirected to the login page.
- The updated About page copy was verified in both languages.
- Public page responses now carry X-Robots-Tag: noindex, nofollow. Page metadata reports noindex, nofollow, noarchive; the admin login remains noindex/nofollow/nocache.
- robots.txt no longer advertises a sitemap while indexing is disabled. sitemap.xml returns an empty URL set.
- Article validation helper checks passed for slug normalization, document text extraction, heading/link/local-media preservation, and rejection of an oversized document.
- Post-deployment web container health is healthy. Its memory snapshot was 85.2 MiB of 768 MiB (11.1%), and CPU was 0.00% at measurement time.
- The daily backup timer remains active. Database counts remain one Super Admin, zero active posts, two previously soft-deleted QA posts, and four media records; this deployment did not change database content.

Authenticated article create/edit/delete actions remain unverified because they require the owner's existing Super Admin browser session. No owner password or session token was requested or changed.
