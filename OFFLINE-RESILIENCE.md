# Public snapshot (phase 1, not enabled in production)

PostgreSQL on NUC remains authoritative. The local exporter reads only published, non-sample, non-deleted translations with an actual publication date. It reuses the existing public article mapper, exports only author display names and public content, and copies only referenced active images. No sessions, account credentials, draft translations, environment files or database dumps are included.

Use an explicitly new absolute output directory with the existing environment supplied securely:
`tsx scripts/export-public-snapshot.ts /path/to/new-snapshot`.
The local output is protected (0700/0600); article objects are content-addressed and the manifest is deterministic. No background worker or upload is installed. Export currently caps at 5,000 translations and fails closed above that limit. This phase scans current published content; subsequent cloud transfer can compare hashes and send only changed objects. Snapshot deletion is represented by removal from the manifest, not by copying soft-deleted rows.

Next phase: provision a dedicated R2 Standard bucket and scoped credentials, use a private bucket with a controlled public read path, upload referenced objects first and atomically switch the manifest last. Reader must not interpret upstream outage as article 404; verify a complete snapshot before switching. Implement retries, serialized publishing, deletion/cache invalidation, reconciliation, and pre-shutdown verification. Do not automatically postpone or disable the NUC shutdown schedule without approval. Test cold reads and images while the NUC origin is unreachable.

R2 is not configured; no live cloud copy, frontend fallback, or automatic synchronization yet. Public snapshots are not a substitute for encrypted off-site backups.
