#!/usr/bin/env python3
"""Publish a validated local public snapshot to a private R2 bucket.

No network access without --execute. All writers must use the same lock protocol.
"""
import argparse
import base64
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import time
import uuid
from urllib.parse import unquote, urlsplit

HASH = re.compile(r"[0-9a-f]{64}\Z")
ARTICLE = re.compile(r"articles/([0-9a-f]{64})\.json\Z")
ASSET = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif)\Z", re.I)
OWNED = re.compile(r"(?:articles/[0-9a-f]{64}\.json|assets/[0-9a-f]{64}|manifests/[0-9a-f]{64}\.json)\Z")
MIMES = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp", "avif": "image/avif"}
MANIFEST_LIMIT = 64 * 1024 * 1024
ARTICLE_LIMIT = 8 * 1024 * 1024
IMAGE_LIMIT = 5 * 1024 * 1024
POINTER = "current.json"
LOCK = "_publisher/lock.json"
GC = "_publisher/gc.json"
GRACE = 48 * 60 * 60
MAX_GC = 200_000


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False, sort_keys=True).encode()


def decode(data):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("Duplicate JSON key")
            result[key] = value
        return result
    return json.loads(data, object_pairs_hook=unique)


def read_local(root, relative, limit):
    # Only fixed, validated relative paths are passed here. Never follow a symlink.
    parts = relative.split("/")
    if any(part in ("", ".", "..") for part in parts) or len(parts) > 2:
        raise ValueError("Invalid snapshot path")
    fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        for part in parts[:-1]:
            child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = child
        file_fd = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        with os.fdopen(file_fd, "rb") as stream:
            import stat
            info = os.fstat(stream.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_size > limit:
                raise ValueError("Invalid snapshot file")
            data = stream.read(limit + 1)
            if len(data) != info.st_size or len(data) > limit:
                raise ValueError("Snapshot file changed")
            return data
    finally:
        os.close(fd)


@dataclass(frozen=True)
class Blob:
    key: str
    digest: str
    size: int | None
    mime: str
    local: str | None = None
    limit: int = MANIFEST_LIMIT


def utc_date(value):
    if not isinstance(value, str) or not value.endswith("Z"):
        raise ValueError("Invalid snapshot timestamp")
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        raise ValueError("Invalid snapshot timestamp") from None


def references(manifest):
    if not isinstance(manifest, dict) or manifest.get("version") != 1:
        raise ValueError("Unsupported manifest")
    index, images = manifest.get("index"), manifest.get("images")
    if not isinstance(index, dict) or set(index) != {"id", "en"} or not isinstance(images, dict):
        raise ValueError("Invalid manifest structure")
    result = {}
    count = 0
    for locale in ("id", "en"):
        if not isinstance(index[locale], list):
            raise ValueError("Invalid article index")
        for entry in index[locale]:
            count += 1
            if count > 100_000 or not isinstance(entry, dict):
                raise ValueError("Invalid article index")
            utc_date(entry.get("publishedAt"))
            slug, alternates = entry.get("slug"), entry.get("alternates")
            if not isinstance(slug, str) or not slug or not all(part and part.isalnum() for part in slug.split("-")):
                raise ValueError("Invalid article slug")
            if not isinstance(alternates, dict) or locale not in alternates:
                raise ValueError("Invalid article alternates")
            for language, url in alternates.items():
                if language not in ("id", "en") or not isinstance(url, str):
                    raise ValueError("Invalid article alternates")
                parsed = urlsplit(url)
                prefix = "/media/" + language + "/article/"
                target = unquote(parsed.path[len(prefix):-1]) if parsed.path.startswith(prefix) and parsed.path.endswith("/") else ""
                if (parsed.scheme != "https" or parsed.netloc != "asakai.id" or parsed.query or parsed.fragment or
                        not target or not all(part and part.isalnum() for part in target.split("-")) or
                        (language == locale and target != slug)):
                    raise ValueError("Invalid article alternates")
            key = entry.get("object")
            match = ARTICLE.fullmatch(key) if isinstance(key, str) else None
            if not match:
                raise ValueError("Invalid article object")
            result[key] = Blob(key, match[1], None, "application/json", key, ARTICLE_LIMIT)
    for name, info in images.items():
        match = ASSET.fullmatch(name) if isinstance(name, str) else None
        if not match or not isinstance(info, dict):
            raise ValueError("Invalid image reference")
        digest, size, mime = info.get("sha256"), info.get("size"), info.get("mime")
        if not isinstance(digest, str) or not HASH.fullmatch(digest) or type(size) is not int or not 0 < size <= IMAGE_LIMIT:
            raise ValueError("Invalid image digest or size")
        utc_date(info.get("expiresAt"))
        if mime != MIMES[match[1].lower()]:
            raise ValueError("Invalid image MIME type")
        key = "assets/" + digest
        if key in result and (result[key].size != size or result[key].mime != mime):
            raise ValueError("Conflicting image references")
        result[key] = Blob(key, digest, size, mime, "assets/" + name, IMAGE_LIMIT)
    return result


def read_blob(root, blob):
    data = read_local(root, blob.local, blob.limit)
    if sha(data) != blob.digest or (blob.size is not None and len(data) != blob.size):
        raise ValueError("Snapshot digest or size mismatch")
    return data


def prepare(root):
    raw = read_local(root, "manifest.json", MANIFEST_LIMIT)
    refs = references(decode(raw))
    # Validate the complete local snapshot before any remote writes.
    blobs = {}
    for key, blob in refs.items():
        data = read_blob(root, blob)
        blobs[key] = Blob(key, blob.digest, len(data), blob.mime, blob.local, blob.limit)
    digest = sha(raw)
    key = "manifests/" + digest + ".json"
    blobs[key] = Blob(key, digest, len(raw), "application/json", "manifest.json")
    return digest, blobs


def status_code(error):
    response = getattr(error, "response", {})
    return str(response.get("Error", {}).get("Code", "")), response.get("ResponseMetadata", {}).get("HTTPStatusCode")


def missing(error):
    code, status = status_code(error)
    return code in ("404", "NoSuchKey", "NotFound") or status == 404


def conflict(error):
    code, status = status_code(error)
    return code in ("PreconditionFailed", "412", "ConditionalRequestConflict") or status in (409, 412)


class Store:
    def __init__(self, client, bucket):
        self.client, self.bucket = client, bucket

    def get(self, key, limit):
        try:
            response = self.client.get_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            if missing(exc):
                return None, None
            raise
        body = response["Body"]
        try:
            data = body.read(limit + 1)
        finally:
            body.close()
        if len(data) > limit:
            raise ValueError("Remote object exceeds limit")
        return data, response.get("ETag")

    def put(self, key, data, mime, **condition):
        return self.client.put_object(
            Bucket=self.bucket, Key=key, Body=data, ContentType=mime,
            CacheControl="private, max-age=0, must-revalidate",
            ContentMD5=base64.b64encode(hashlib.md5(data, usedforsecurity=False).digest()).decode(),
            Metadata={"sha256": sha(data)}, **condition,
        )

    def check(self, key, digest, size):
        try:
            head = self.client.head_object(Bucket=self.bucket, Key=key)
        except Exception as exc:
            if missing(exc):
                return False
            raise
        if head.get("ContentLength") != size or head.get("Metadata", {}).get("sha256") != digest:
            raise ValueError("Remote immutable object mismatch")
        return True

    def immutable(self, blob, data):
        if self.check(blob.key, blob.digest, len(data)):
            return False
        try:
            self.put(blob.key, data, blob.mime, IfNoneMatch="*")
        except Exception as exc:
            if not conflict(exc) or not self.check(blob.key, blob.digest, len(data)):
                raise
        if not self.check(blob.key, blob.digest, len(data)):
            raise ValueError("Remote verification failed")
        return True

    @contextmanager
    def locked(self):
        token = encode({"token": str(uuid.uuid4()), "created": int(time.time())})
        try:
            self.put(LOCK, token, "application/json", IfNoneMatch="*")
        except Exception as exc:
            if conflict(exc):
                raise RuntimeError("Publisher lock exists; verify no publisher is running before manual recovery") from None
            raise
        try:
            yield
        finally:
            current, _ = self.get(LOCK, 8192)
            if current != token:
                raise RuntimeError("Publisher lock ownership changed; manual recovery required")
            self.client.delete_object(Bucket=self.bucket, Key=LOCK)

    def pointer(self):
        raw, etag = self.get(POINTER, 8192)
        if raw is None:
            return None, None
        obj = decode(raw)
        if not isinstance(obj, dict) or obj.get("version") != 1 or not isinstance(obj.get("manifest"), str) or not HASH.fullmatch(obj["manifest"]):
            raise ValueError("Invalid remote pointer")
        previous = obj.get("previous")
        if previous is not None and (not isinstance(previous, str) or not HASH.fullmatch(previous) or
                type(obj.get("previous_until")) is not int or obj["previous_until"] < 0):
            raise ValueError("Invalid previous manifest")
        if not etag:
            raise ValueError("Remote pointer has no ETag")
        return obj, etag

    def manifest_refs(self, digest):
        raw, _ = self.get("manifests/" + digest + ".json", MANIFEST_LIMIT)
        if raw is None or sha(raw) != digest:
            raise ValueError("Remote manifest missing or corrupt")
        return references(decode(raw))

    def protected(self, pointer, now):
        if pointer is None:
            return set()
        result = set()
        previous = pointer.get("previous") if pointer.get("previous") and pointer.get("previous_until", 0) > now else None
        for digest in (pointer["manifest"], previous):
            if digest:
                result.add("manifests/" + digest + ".json")
                result.update(self.manifest_refs(digest))
        return result


def publish(store, root, digest, blobs, verify_all=False):
    with store.locked():
        pointer, etag = store.pointer()
        active = store.manifest_refs(pointer["manifest"]) if pointer else {}
        if pointer and pointer["manifest"] == digest:
            active = blobs
        uploaded = 0
        for key, blob in blobs.items():
            if key in active and not verify_all:
                continue
            data = read_blob(root, blob)
            if store.immutable(blob, data):
                uploaded += 1
        if pointer and pointer["manifest"] == digest:
            return {"uploaded": uploaded, "changed": False}
        # Manifest is an immutable object. The pointer is written only after all
        # new referenced objects have been verified.
        # Reintroduced objects restart their unreferenced grace period.
        gc_state = read_gc(store, int(time.time()))
        remaining = {key: stamp for key, stamp in gc_state.items() if key not in blobs}
        if remaining != gc_state:
            store.put(GC, encode(remaining), "application/json")
        new_pointer = encode({"version": 1, "manifest": digest,
                              "previous": pointer["manifest"] if pointer else None,
                              "previous_until": int(time.time()) + GRACE if pointer else None})
        condition = {"IfMatch": etag} if pointer else {"IfNoneMatch": "*"}
        store.put(POINTER, new_pointer, "application/json", **condition)
        return {"uploaded": uploaded, "changed": True}


def read_gc(store, now):
    old_raw, _ = store.get(GC, 32 * 1024 * 1024)
    old = decode(old_raw) if old_raw is not None else {}
    if not isinstance(old, dict) or len(old) > MAX_GC:
        raise ValueError("Invalid garbage collection state")
    for key, stamp in old.items():
        if not OWNED.fullmatch(key) or type(stamp) is not int or not 0 <= stamp <= now:
            raise ValueError("Invalid garbage collection entry")
    return old


def prune_locked(store, execute, now):
    pointer, _ = store.pointer()
    if pointer is None:
        raise ValueError("No current snapshot; pruning refused")
    protected = store.protected(pointer, now)
    old = read_gc(store, now)
    candidates = {}
    for prefix in ("articles/", "assets/", "manifests/"):
        pages = store.client.get_paginator("list_objects_v2").paginate(Bucket=store.bucket, Prefix=prefix)
        for page in pages:
            for item in page.get("Contents", []):
                key = item["Key"]
                if OWNED.fullmatch(key) and key not in protected:
                    candidates[key] = old.get(key, now)
                    if len(candidates) > MAX_GC:
                        raise ValueError("Garbage collection limit exceeded")
    eligible = [key for key, stamp in candidates.items() if now - stamp >= GRACE]
    if execute:
        for key in eligible:
            store.client.delete_object(Bucket=store.bucket, Key=key)
            del candidates[key]
        store.put(GC, encode(candidates), "application/json")
    return {"unreferenced": len(candidates) + (len(eligible) if execute else 0),
            "eligible": len(eligible), "deleted": len(eligible) if execute else 0}


def make_store():
    account = os.environ.get("R2_ACCOUNT_ID", "")
    bucket = os.environ.get("R2_BUCKET", "")
    access = os.environ.get("R2_ACCESS_KEY_ID", "")
    secret = os.environ.get("R2_SECRET_ACCESS_KEY", "")
    if not re.fullmatch(r"[0-9a-f]{32}", account) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,61}[a-z0-9]", bucket) or not access or not secret:
        raise ValueError("Set valid R2_ACCOUNT_ID, R2_BUCKET and scoped R2 credentials")
    import boto3
    from botocore.config import Config
    client = boto3.client("s3", endpoint_url="https://" + account + ".r2.cloudflarestorage.com",
        region_name="auto", aws_access_key_id=access, aws_secret_access_key=secret,
        config=Config(signature_version="s3v4", connect_timeout=10, read_timeout=60,
                      retries={"mode": "standard", "total_max_attempts": 3},
                      request_checksum_calculation="when_required",
                      response_checksum_validation="when_required"))
    return Store(client, bucket)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    pub = commands.add_parser("publish")
    pub.add_argument("snapshot", type=Path)
    pub.add_argument("--execute", action="store_true")
    pub.add_argument("--verify-all", action="store_true")
    gc = commands.add_parser("prune")
    gc.add_argument("--execute", action="store_true")
    args = parser.parse_args()
    if args.command == "publish":
        digest, blobs = prepare(args.snapshot)
        if not args.execute:
            result = {"dry_run": True, "manifest": digest, "objects": len(blobs)}
        else:
            result = publish(make_store(), args.snapshot, digest, blobs, args.verify_all)
    else:
        # A prune dry run performs remote reads but makes no writes.
        store = make_store()
        if args.execute:
            with store.locked():
                result = prune_locked(store, True, int(time.time()))
        else:
            result = prune_locked(store, False, int(time.time()))
    print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Do not print SDK exceptions, request details, credentials or content.
        if isinstance(error, (ValueError, RuntimeError)) and not hasattr(error, "response"):
            message = str(error)
        else:
            message = type(error).__name__
        print("Snapshot operation failed: " + message, file=sys.stderr)
        sys.exit(1)
