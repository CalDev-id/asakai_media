# Asakai Media free snapshot

The NUC remains the source of truth. This publishes only non-sample, published
translations and their referenced images from the rolling 30-day window to a
dedicated Cloudflare Workers KV namespace. The Worker exposes read-only access
to objects referenced by the current manifest. It never exposes write or list
operations. A snapshot expires after 24 hours without a successful refresh.

## Limits and failure behavior

Use the Workers Free plan only. Free KV has daily operation limits and a 1 GB
storage limit. The publisher caps its own journal at 700 MiB and 750 writes and
deletes per UTC day. Shared account usage can still exhaust Cloudflare's limits.
On failure the active pointer is left unchanged. Unreferenced, journaled copies
are removed after 48 hours. Original database rows and media files are never
deleted. If limits are exhausted, sync waits for a later run. No paid upgrade or
R2 activation is required.

## NUC

Install `run-snapshot.sh` as
`/usr/local/libexec/asakai-media-snapshot` and the service and timer into
`/etc/systemd/system/`. The service reads `/etc/asakai-media/kv.env` containing
`CF_ACCOUNT_ID`, `CF_KV_NAMESPACE_ID`, and `CF_KV_API_TOKEN`. Keep the file
root-readable only. Use a dedicated KV Write token with an expiry and rotate it
before expiry. The API currently scopes this permission to the account.

The timer runs hourly during NUC operating hours. It reuses the production
container image with a read-only application and media mount, a 256 MiB RAM
limit and a quarter CPU. Database fingerprinting skips export when nothing
changed. The exporter reads originals directly and does not duplicate images
on disk. Temporary article JSON is removed after each run. A locked journal
protects active objects and resumes interrupted uploads. Review service logs
after deployment. Do not run multiple writers against the namespace.

Cloudflare KV is eventually consistent. A new manifest can take time to appear
globally. The frontend must enable its snapshot reader only after live checks.
