#!/usr/bin/env python3
"""Publish a rolling public snapshot to a dedicated Cloudflare Workers Free KV.

The default is offline validation. A single NUC writer must own this namespace.
Only previously journaled, unreferenced copies can be removed after the grace period.
"""
import argparse
from contextlib import contextmanager
import fcntl
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import HTTPRedirectHandler, Request, build_opener

from r2_snapshot import Blob, HASH, OWNED, POINTER, decode, prepare, read_blob, read_local, references, sha

MAX_MANIFEST = 2 * 1024 * 1024
MAX_STORAGE = 700 * 1024 * 1024
DAILY_WRITES = 750
DAILY_DELETES = 750
GRACE = 48 * 60 * 60
VALID_FOR = 24 * 60 * 60
REFRESH_BELOW = 18 * 60 * 60
STATE_DIR = Path(os.environ.get("ASAKAI_KV_STATE_DIR", "/var/lib/asakai-media-snapshot"))

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class CloudflareKV:
    def __init__(self):
        account = os.environ.get("CF_ACCOUNT_ID", "")
        namespace = os.environ.get("CF_KV_NAMESPACE_ID", "")
        self.token = os.environ.get("CF_KV_API_TOKEN", "")
        if not re.fullmatch("[0-9a-f]{32}", account) or not re.fullmatch("[0-9a-f]{32}", namespace) or not self.token:
            raise ValueError("Missing KV configuration")
        self.base = ("https://api.cloudflare.com/client/v4/accounts/" + account +
                     "/storage/kv/namespaces/" + namespace + "/values/")
        self.opener = build_opener(NoRedirect)

    def request(self, method, key, data=None):
        if key != POINTER and not OWNED.fullmatch(key):
            raise ValueError("Invalid KV key")
        req = Request(self.base + quote(key, safe=""), data=data, method=method,
                      headers={"Authorization": "Bearer " + self.token,
                               "Content-Type": "application/octet-stream"})
        try:
            with self.opener.open(req, timeout=30) as response:
                if method == "GET":
                    body = response.read(MAX_MANIFEST + 1)
                    if len(body) > MAX_MANIFEST:
                        raise ValueError("Remote object too large")
                    return body
                result = json.loads(response.read(65536))
                if result.get("success") is not True:
                    raise RuntimeError("KV operation failed")
        except HTTPError as error:
            if method in ("GET", "DELETE") and error.code == 404:
                return None
            raise RuntimeError("KV HTTP " + str(error.code)) from None

    def get(self, key):
        return self.request("GET", key)

    def put(self, key, data):
        self.request("PUT", key, data)

    def delete(self, key):
        self.request("DELETE", key)


def save_state(directory, state):
    fd, name = tempfile.mkstemp(prefix=".state-", dir=directory)
    try:
        with os.fdopen(fd, "w") as stream:
            json.dump(state, stream, separators=(",", ":"), sort_keys=True)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, directory / "state.json")
        parent = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(parent)
        finally:
            os.close(parent)
    finally:
        if os.path.exists(name):
            os.unlink(name)


@contextmanager
def locked_state(directory):
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    with open(directory / "lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        file = directory / "state.json"
        state = json.loads(file.read_text()) if file.exists() else {
            "version": 1, "records": {}, "day": "", "writes": 0, "deletes": 0
        }
        if state.get("version") != 1 or not isinstance(state.get("records"), dict):
            raise ValueError("Invalid local journal")
        for key, record in state["records"].items():
            if not OWNED.fullmatch(key) or not isinstance(record, dict) or type(record.get("size")) is not int or record["size"] < 0:
                raise ValueError("Invalid journal record")
            if type(record.get("last_ref")) is not int or record["last_ref"] < 0 or type(record.get("uploaded")) is not bool:
                raise ValueError("Invalid journal record")
        yield state


def remote_active(store):
    raw = store.get(POINTER)
    if raw is None:
        return None, set()
    pointer = decode(raw)
    digest = pointer.get("manifest")
    if pointer.get("version") != 1 or not isinstance(digest, str) or not HASH.fullmatch(digest):
        raise ValueError("Invalid remote pointer")
    key = "manifests/" + digest + ".json"
    manifest = store.get(key)
    if manifest is None or sha(manifest) != digest:
        raise ValueError("Invalid remote manifest")
    return digest, set(references(decode(manifest))) | {key}


def sync_day(state, now):
    day = time.strftime("%Y-%m-%d", time.gmtime(now))
    if state["day"] != day:
        state.update(day=day, writes=0, deletes=0)


def clean(store, active, keep, state, persist, now):
    records = state["records"]
    if any(key not in records for key in active):
        raise ValueError("Remote snapshot is missing from local journal; cleanup refused")
    for key in active:
        records[key]["last_ref"] = now
    persist(state)
    removed = 0
    for key, record in list(records.items()):
        if key in active or key in keep or now - record["last_ref"] < GRACE:
            continue
        if state["deletes"] >= DAILY_DELETES:
            break
        state["deletes"] += 1
        persist(state)
        store.delete(key)
        del records[key]
        removed += 1
        persist(state)
    return removed


def prune(store, state, persist, now):
    sync_day(state, now)
    digest, active = remote_active(store)
    if not digest:
        raise ValueError("No current snapshot; cleanup refused")
    removed = clean(store, active, set(), state, persist, now)
    heartbeat(store, digest, state, persist, now)
    return {"deleted": removed}


def heartbeat(store, digest, state, persist, now):
    pointer = decode(store.get(POINTER))
    if pointer.get("manifest") != digest:
        raise ValueError("Remote pointer changed; refresh refused")
    until = pointer.get("valid_until")
    if type(until) is int and until >= now + REFRESH_BELOW:
        return
    if state["writes"] >= DAILY_WRITES:
        return
    state["writes"] += 1
    persist(state)
    store.put(POINTER, json.dumps({"version": 1, "manifest": digest, "valid_until": now + VALID_FOR},
                                 separators=(",", ":")).encode())


def prepare_reference(root, media_root):
    # Media is immutable and read directly from the existing storage directory.
    # Verify its size now and its digest before any new upload.
    import stat
    raw = read_local(root, "manifest.json", MAX_MANIFEST)
    refs = references(decode(raw))
    blobs = {}
    directory = os.open(media_root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for key, blob in refs.items():
            if key.startswith("assets/"):
                name = blob.local.removeprefix("assets/")
                if "/" in name or name in ("", ".", ".."):
                    raise ValueError("Invalid media path")
                fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
                try:
                    info = os.fstat(fd)
                    if not stat.S_ISREG(info.st_mode) or info.st_size != blob.size:
                        raise ValueError("Media size mismatch")
                finally:
                    os.close(fd)
                blobs[key] = blob
            else:
                data = read_blob(root, blob)
                blobs[key] = Blob(key, blob.digest, len(data), blob.mime, blob.local, blob.limit)
    finally:
        os.close(directory)
    digest = sha(raw)
    key = "manifests/" + digest + ".json"
    blobs[key] = Blob(key, digest, len(raw), "application/json", "manifest.json")
    return digest, blobs


def read_publish_blob(root, blob, media_root):
    if media_root and blob.key.startswith("assets/"):
        data = read_local(media_root, blob.local.removeprefix("assets/"), blob.limit)
        if len(data) != blob.size or sha(data) != blob.digest:
            raise ValueError("Media digest or size mismatch")
        return data
    return read_blob(root, blob)


def publish(store, root, digest, blobs, state, persist, now, media_root=None):
    sync_day(state, now)
    active_digest, active = remote_active(store)
    records = state["records"]
    if active_digest and state.get("pending_pointer") == active_digest:
        state.pop("pending_pointer", None)
    if active and any(key not in records for key in active):
        raise ValueError("Remote snapshot is missing from local journal; cleanup refused")
    if not active and any(record.get("published") for record in records.values()) and not state.get("pending_pointer"):
        raise ValueError("Previously published pointer is missing; cleanup refused")
    # Never delete active or currently desired objects, even if a run failed.
    removed = clean(store, active, blobs, state, persist, now) if active else 0

    used = sum(record["size"] for record in records.values())
    additional = sum(blob.size for key, blob in blobs.items() if key not in records)
    if used + additional > MAX_STORAGE:
        raise ValueError("Local 700 MiB safety limit reached; snapshot unchanged")

    uploaded = 0
    for key, blob in blobs.items():
        record = records.get(key)
        if record and record["uploaded"]:
            continue
        # Reserve a write for the pointer. A later run resumes after midnight UTC.
        if state["writes"] >= DAILY_WRITES - 1:
            return {"changed": False, "deferred": True, "uploaded": uploaded, "deleted": removed}
        data = read_publish_blob(root, blob, media_root)
        records[key] = {"size": len(data), "last_ref": now, "uploaded": False}
        state["writes"] += 1
        persist(state)
        store.put(key, data)
        records[key]["uploaded"] = True
        persist(state)
        uploaded += 1

    if active_digest == digest:
        heartbeat(store, digest, state, persist, now)
        return {"changed": False, "uploaded": uploaded, "deleted": removed}
    if state["writes"] >= DAILY_WRITES:
        return {"changed": False, "deferred": True, "uploaded": uploaded, "deleted": removed}
    # Persist both generations before changing the pointer, including on crash.
    for key in set(blobs) | active:
        records[key]["last_ref"] = now
    for key in blobs:
        records[key]["published"] = True
    state["pending_pointer"] = digest
    state["writes"] += 1
    persist(state)
    pointer = json.dumps({"version": 1, "manifest": digest, "valid_until": now + VALID_FOR},
                         separators=(",", ":")).encode()
    store.put(POINTER, pointer)
    state.pop("pending_pointer", None)
    persist(state)
    return {"changed": True, "uploaded": uploaded, "deleted": removed}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, nargs="?")
    parser.add_argument("--prune", action="store_true")
    parser.add_argument("--execute", action="store_true")
    args = parser.parse_args()
    if args.prune:
        if args.snapshot or not args.execute:
            parser.error("--prune requires --execute and no snapshot")
        with locked_state(STATE_DIR) as state:
            result = prune(CloudflareKV(), state, lambda value: save_state(STATE_DIR, value), int(time.time()))
        print(json.dumps(result, sort_keys=True))
        return
    if not args.snapshot:
        parser.error("snapshot is required")
    raw = read_local(args.snapshot, "manifest.json", MAX_MANIFEST)
    media_root = os.environ.get('ASAKAI_MEDIA_READONLY_DIR')
    digest, blobs = prepare_reference(args.snapshot, media_root) if media_root else prepare(args.snapshot)
    if sha(raw) != digest:
        raise ValueError("Manifest changed during validation")
    if not args.execute:
        print(json.dumps({"dry_run": True, "objects": len(blobs), "bytes": sum(b.size for b in blobs.values())}))
        return
    with locked_state(STATE_DIR) as state:
        result = publish(CloudflareKV(), args.snapshot, digest, blobs, state,
                         lambda value: save_state(STATE_DIR, value), int(time.time()), media_root)
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Never print request details, content or credentials.
        message = str(error) if isinstance(error, (ValueError, RuntimeError)) else type(error).__name__
        print("KV snapshot failed: " + message, file=sys.stderr)
        sys.exit(1)
