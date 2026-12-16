#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
umask 077
hour=$(TZ=Asia/Jakarta date +%H)
if (( 10#$hour < 6 || 10#$hour >= 21 )); then exit 0; fi
: "${CF_KV_API_TOKEN:?KV token is required}" "${CF_ACCOUNT_ID:?Account ID is required}" "${CF_KV_NAMESPACE_ID:?Namespace ID is required}"
root=/var/lib/asakai-media-snapshot
repo=/home/caldev/projects/asakai_media
install -d -m 0700 "$root"
install -d -o 1001 -g 1001 -m 0700 "$root/work"
exec 9>/run/lock/asakai-media-snapshot.lock
flock -n 9 || exit 0
work=$(mktemp -d "$root/work/run.XXXXXXXX")
chown 1001:1001 "$work"
trap 'rm -rf -- "$work"' EXIT

# Read only the database connection from the existing protected application file.
DATABASE_URL=$(python3 -c 'import sys; lines=open(sys.argv[1]).read().splitlines(); v=next(x.split("=",1)[1] for x in lines if x.startswith("DATABASE_URL=")); print(v[1:-1] if len(v)>1 and v[0]==v[-1] and v[0] in "\"\x27" else v)' /etc/asakai-media/asakai.env)
export DATABASE_URL
previous=""
if [ -f "$root/fingerprint" ]; then previous=$(cat "$root/fingerprint"); fi
# Reuse the already installed production image and read-only application files.
image=$(docker inspect --format '{{.Image}}' asakai-media-web)
env -u CF_KV_API_TOKEN docker run --rm --name asakai-media-snapshot-export \
  --network homeserver-db --user 1001:1001 --read-only --cap-drop ALL \
  --security-opt no-new-privileges --memory 256m --cpus 0.25 --pids-limit 64 \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m,mode=1777 \
  --mount "type=bind,source=$repo/node_modules,target=/app/node_modules,readonly" \
  --mount "type=bind,source=$repo/src,target=/app/src,readonly" \
  --mount "type=bind,source=$repo/package.json,target=/app/package.json,readonly" \
  --mount "type=bind,source=$repo/tsconfig.json,target=/app/tsconfig.json,readonly" \
  --mount "type=bind,source=$repo/scripts,target=/app/scripts,readonly" \
  --mount "type=bind,source=/srv/asakai-media-storage,target=/data/media,readonly" \
  --mount "type=bind,source=$work,target=/snapshot" \
  --workdir /app --env DATABASE_URL --env "PREVIOUS_FINGERPRINT=$previous" \
  --env MEDIA_STORAGE_DIR=/data/media --env TSX_DISABLE_CACHE=1 \
  --env ASAKAI_SNAPSHOT_REFERENCE_MEDIA=1 --env ASAKAI_SNAPSHOT_MAX_BYTES=734003200 \
  "$image" sh -ec '
    fingerprint=$(node scripts/snapshot-fingerprint.cjs)
    case "$fingerprint" in *[!0-9a-f]*|"") exit 1;; esac
    if [ "$fingerprint" = "$PREVIOUS_FINGERPRINT" ]; then exit 0; fi
    node_modules/.bin/tsx scripts/export-public-snapshot.ts /snapshot/current
    printf "%s" "$fingerprint" > /snapshot/fingerprint
  '
unset DATABASE_URL
export ASAKAI_MEDIA_READONLY_DIR=/srv/asakai-media-storage
if [ ! -f "$work/fingerprint" ]; then
  python3 "$repo/scripts/kv_snapshot.py" --prune --execute
  exit 0
fi
result=$(python3 "$repo/scripts/kv_snapshot.py" "$work/current" --execute)
printf '%s\n' "$result"
if printf '%s' "$result" | python3 -c 'import json,sys; sys.exit(1 if json.load(sys.stdin).get("deferred") else 0)'; then
  install -m 0600 "$work/fingerprint" "$root/fingerprint.new"
  mv -f "$root/fingerprint.new" "$root/fingerprint"
fi
