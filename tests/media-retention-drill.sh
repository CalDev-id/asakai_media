#!/usr/bin/env bash
# Run as root on HomeServer; uses a standalone test-only PostgreSQL container.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
stage="$PWD"
# Ensure nested bind mount targets exist in a clean worktree.
mkdir -p "$stage/node_modules" "$stage/src/generated/prisma"
drill=$(mktemp -d /var/tmp/asakai-media-gc-drill.XXXXXX)
net=asakai-media-gc-test-net
db=asakai-media-gc-test-db
created_net=0
created_db=0
cleanup() {
 if ((created_db)); then docker rm -f "$db" >/dev/null 2>&1 || true; fi
 if ((created_net)); then docker network rm "$net" >/dev/null 2>&1 || true; fi
 rm -rf --one-file-system -- "$drill"
}
trap cleanup EXIT
mkdir -p "$drill/media" "$drill/backups/snapshots"
docker network create --internal "$net" >/dev/null
created_net=1
docker run -d --rm --name "$db" --network "$net" --network-alias gc-db --memory 256m --cpus .5 \
 -e POSTGRES_USER=fixture -e POSTGRES_PASSWORD=fixture-only -e POSTGRES_DB=asakai_gc_test postgres:17-alpine >/dev/null
created_db=1
for i in $(seq 1 30); do if docker exec "$db" pg_isready -U fixture -d asakai_gc_test >/dev/null 2>&1; then break; fi;sleep 1;done
common=(--network "$net" --memory 768m --cpus .75 -v "$stage:/app:ro" -v /home/caldev/projects/asakai_media/node_modules:/app/node_modules:ro -v /home/caldev/projects/asakai_media/src/generated/prisma:/app/src/generated/prisma:ro -v "$drill:/drill" -e ASAKAI_GC_TEST=1 -e DATABASE_URL=postgresql://fixture:fixture-only@gc-db:5432/asakai_gc_test?schema=public -w /app)
docker run --rm "${common[@]}" node:24-bookworm-slim node_modules/.bin/prisma migrate deploy
fixture() { docker run --rm "${common[@]}" node:24-bookworm-slim node_modules/.bin/tsx tests/media-retention.integration.mjs "$1"; }
fixture initial
stamp=$(date -u +%Y%m%d-%H%M%S)
snap="$drill/backups/snapshots/$stamp"
mkdir "$snap"
cp -a "$drill/media" "$snap/media"
docker exec "$db" pg_dump -U fixture -d asakai_gc_test -Fc > "$snap/database.dump"
(cd "$snap"; find database.dump media -type f -print0 | sort -z | xargs -0 -r sha256sum > SHA256SUMS)
python3 - "$drill" "$snap" <<'PY'
import json,sys
from pathlib import Path
d,s=map(Path,sys.argv[1:])
a=json.loads((d/"fixture.json").read_text())["assets"]
(s/"media"/a["missingBackup"]["storageKey"]).unlink()
p=s/"media"/a["corruptBackup"]["storageKey"]
b=bytearray(p.read_bytes());b[-1]^=1;p.write_bytes(b)
PY
gc() { python3 scripts/media-retention.py --drill-root "$drill" "$@"; }
gc | grep 'Eligible assets older than 7 days: 4,'
# No fresh backup -> nothing removed.
old=$(date -u -d '4 hours ago' +%Y%m%d-%H%M%S)
mv "$snap" "$drill/backups/snapshots/$old"
gc --apply | grep 'No complete backup within 3 hours'
mv "$drill/backups/snapshots/$old" "$snap"
# A concurrent shared publish lock prevents deletion.
docker exec "$db" psql -U fixture -d asakai_gc_test -qAt -c 'BEGIN; SELECT pg_advisory_xact_lock_shared(6172026,7301); SELECT pg_sleep(8); COMMIT;' >/dev/null &
lock_pid=$!
for i in $(seq 1 20); do
 if [ "$(docker exec "$db" psql -U fixture -d asakai_gc_test -Atc "SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND classid=6172026 AND objid=7301 AND granted")" = 1 ]; then break; fi
 sleep .1
done
gc --apply | grep 'Publisher or database writer active; skipped.'
wait "$lock_pid"
fixture publish-race
# Simulate a stale candidate list from before a publisher committed.
PYTHONDONTWRITEBYTECODE=1 python3 - "$drill" <<'PY'
from pathlib import Path
import importlib.util,json,sys
root=Path(sys.argv[1])
spec=importlib.util.spec_from_file_location("gc","scripts/media-retention.py")
gc=importlib.util.module_from_spec(spec);spec.loader.exec_module(gc)
key=json.loads((root/"fixture.json").read_text())["assets"]["race"]["storageKey"]
assert gc.delete_rows("asakai-media-gc-test-db","asakai_gc_test",{key:gc.file_identity(root/"media"/key)})=={}
print("PASS: transactional candidate recheck protects image published after initial scan.")
PY
gc --apply | grep 'DB rows deleted: 1; files unlinked: 1;'
fixture check-after
echo "MEDIA RETENTION DRILL PASSED"
