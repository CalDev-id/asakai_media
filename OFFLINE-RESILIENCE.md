# Public snapshot (local exporter, not enabled in production)

PostgreSQL on NUC remains authoritative. The local exporter reads only published, non-sample, non-deleted translations with a publication date within the latest rolling 30 days (UTC, inclusive). Older articles, translations and their source files remain in PostgreSQL and NUC storage, even after they leave a public snapshot. It reuses the existing public article mapper, exports only author display names and public content, and copies only referenced active images. No sessions, account credentials, draft translations, environment files or database dumps are included.

Use an explicitly new absolute output directory with the existing environment supplied securely:
`tsx scripts/export-public-snapshot.ts /path/to/new-snapshot`.
The local output is protected (0700/0600); article objects are content-addressed and the manifest is deterministic. No background worker or upload is installed. This phase reads published translations in the 30-day window and queries only their referenced active media; subsequent cloud transfer can compare hashes and send only changed objects. Snapshot expiration/deletion is represented by removal from the manifest, not by deleting NUC data. Cloud garbage collection must only delete objects unreferenced by the verified current manifest and any retained rollback manifest after an appropriate grace period; age alone is not sufficient for shared images. The reader must fetch older articles from NUC when available and return a temporary-unavailable response (not a false 404) if NUC is down and the article is absent from the snapshot. The exporter reads 50 translations at a time using publication time and ID as the cursor, separately for each language. A repeatable-read transaction keeps all pages consistent. It has a 100,000-translation and 64 MiB manifest safety limit and a five-minute transaction timeout. Large exports still need disk space for a complete local snapshot and read every referenced image. Failures remove the staging directory and leave existing snapshots untouched.

Next phase: provision a dedicated private R2 Standard bucket and scoped credentials with billing approval. A controlled public reader and frontend fallback remain to be implemented. The reader must not interpret upstream outage as article 404. Test cold reads and images while the NUC origin is unreachable. Do not automatically postpone or disable the NUC shutdown schedule without approval.

R2 is not configured; no live cloud copy, frontend fallback, or automatic synchronization yet. Public snapshots are not a substitute for encrypted off-site backups.

New uploads are optimized on the backend (soft 200 KiB target, max 1920 px for static compressed output, no enlargement, alpha preserved). Already efficient originals and animations are retained when appropriate; actual file extensions and MIME types follow stored bytes. Existing assets are not rewritten. Two concurrent upload slots, 5 MiB per file, 16-megapixel input safety limit; overload returns 503 with Retry-After. Agent clients must honor retry semantics.

The isolated pagination integration test covers more than 5,000 translations, equal timestamps, bilingual alternates, Unicode slugs, shared media, changed objects and failed-export cleanup. Run only against a fresh disposable database named `asakai_pages_test` at host `snapshot-db` with `ASAKAI_PAGES_TEST=1`.


## Private R2 publisher (manual, disabled by default)

The Python publisher uses the S3-compatible R2 API and a dedicated private Standard bucket. It has no scheduled job and does not enable Cloudflare billing. Install the pinned SDK in an isolated Python environment with scripts/requirements-r2.txt. Supply R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY securely in the process environment. Never commit credentials or paste them into logs.

Run locally first

    python3 scripts/r2_snapshot.py publish /absolute/path/to/snapshot

This validates local file hashes without network access. With a configured bucket and explicit approval to use metered R2, add --execute to publish. Add --verify-all for a full remote reconciliation. The normal path trusts immutable objects in the current manifest and checks newly needed objects, reducing repeated reads. Remote object hashes are verified using stored metadata and byte length; uploads also carry Content-MD5. A conditional write switches current.json only after all objects and the manifest exist. The pointer names the current manifest digest and a previous digest with a 48-hour rollback deadline. Readers must resolve asset storage keys through the manifest image SHA-256 and must enforce the current manifest on public requests.

Pruning is separate and never scheduled automatically. The dry run reads the bucket. With --execute, prune records the first time an owned object is observed unreferenced and deletes it only after 48 hours of observed absence. Current and unexpired rollback manifests and their shared objects are protected. Reintroducing an object resets its grace period. Pruning only touches the documented articles/, assets/ and manifests/ key formats. It never deletes NUC data. The publisher and pruner use the same conditional lock; all writers must follow this protocol and the bucket must be dedicated to this publisher. A crash can leave a lock. Before removing it manually, verify that no publisher or pruner is running. Never use an automatic timeout to steal the lock.

    python3 scripts/r2_snapshot.py publish /absolute/path/to/snapshot --execute
    python3 scripts/r2_snapshot.py publish /absolute/path/to/snapshot --execute --verify-all
    python3 scripts/r2_snapshot.py prune
    python3 scripts/r2_snapshot.py prune --execute

R2 usage can incur charges beyond the free Standard allowances. No billing cap is enforced by this script. Check storage and operation usage before scheduling, and configure appropriate monitoring. Do not expose the bucket directly: a controlled reader and frontend fallback are still required. Validate against a disposable R2 bucket before enabling any schedule or cloud deletion. The included unit tests use an in-memory S3 substitute and do not validate real Cloudflare access.

Each image includes an expiry derived from its latest referencing article. The reader also checks publication and image expiry against the rolling 30-day window if synchronization stops. Shared images remain available while any current article references them.
