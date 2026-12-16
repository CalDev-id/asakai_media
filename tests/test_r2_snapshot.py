import base64
from datetime import datetime, timezone
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("r2_snapshot", Path(__file__).resolve().parents[1] / "scripts/r2_snapshot.py")
r2 = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = r2
spec.loader.exec_module(r2)


class ServiceError(Exception):
    def __init__(self, code, status):
        self.response = {"Error": {"Code": code}, "ResponseMetadata": {"HTTPStatusCode": status}}


class FakeS3:
    def __init__(self):
        self.objects = {}
        self.writes = []
        self.fail_key = None

    def put_object(self, Bucket, Key, Body, **kwargs):
        if Key == self.fail_key:
            raise ServiceError("InternalError", 500)
        old = self.objects.get(Key)
        if kwargs.get("IfNoneMatch") == "*" and old is not None:
            raise ServiceError("PreconditionFailed", 412)
        if "IfMatch" in kwargs and (not old or old["ETag"] != kwargs["IfMatch"]):
            raise ServiceError("PreconditionFailed", 412)
        if "ContentMD5" in kwargs:
            assert kwargs["ContentMD5"] == base64.b64encode(hashlib.md5(Body, usedforsecurity=False).digest()).decode()
        self.objects[Key] = {"data": Body, "Metadata": kwargs.get("Metadata", {}),
                             "ETag": '"' + r2.sha(Body) + '"', "ContentLength": len(Body)}
        self.writes.append(Key)
        return {"ETag": self.objects[Key]["ETag"]}

    def head_object(self, Bucket, Key):
        if Key not in self.objects:
            raise ServiceError("NoSuchKey", 404)
        return self.objects[Key]

    def get_object(self, Bucket, Key):
        obj = self.head_object(Bucket, Key)
        return {**obj, "Body": io.BytesIO(obj["data"])}

    def delete_object(self, Bucket, Key):
        self.objects.pop(Key, None)

    def get_paginator(self, operation):
        assert operation == "list_objects_v2"
        return self

    def paginate(self, Bucket, Prefix):
        keys = sorted(k for k in self.objects if k.startswith(Prefix))
        return [{"Contents": [{"Key": k} for k in keys[i:i+2]]} for i in range(0, len(keys), 2)]


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.client = FakeS3()
        self.store = r2.Store(self.client, "test-bucket")
        self.clock = patch.object(r2.time, "time", return_value=1_800_000_000)
        self.clock.start()
        self.addCleanup(self.clock.stop)
        self.addCleanup(self.tmp.cleanup)

    def snapshot(self, label, image=b"shared image"):
        path = self.root / label
        (path / "articles").mkdir(parents=True)
        (path / "assets").mkdir()
        body = r2.encode({"article": {"title": label}, "alternates": {}})
        article = "articles/" + r2.sha(body) + ".json"
        (path / article).write_bytes(body)
        name = "00000000-0000-0000-0000-000000000001.png"
        (path / "assets" / name).write_bytes(image)
        manifest = {"version": 1, "index": {"id": [{"object": article, "slug": label, "publishedAt": "2026-12-15T00:00:00Z",
                                     "alternates": {"id": "https://asakai.id/media/id/article/" + label + "/"}}], "en": []},
                    "images": {name: {"size": len(image), "mime": "image/png", "sha256": r2.sha(image), "expiresAt": "2027-01-14T00:00:00Z"}}}
        (path / "manifest.json").write_bytes(r2.encode(manifest))
        return path

    def publish(self, path, verify_all=False):
        digest, blobs = r2.prepare(path)
        return r2.publish(self.store, path, digest, blobs, verify_all)

    def test_incremental_and_reconcile(self):
        a, b = self.snapshot("a"), self.snapshot("b")
        first = self.publish(a)
        self.assertTrue(first["changed"])
        pointer, _ = self.store.pointer()
        old = pointer["manifest"]
        self.client.writes.clear()
        self.assertTrue(self.publish(b)["changed"])
        self.assertFalse(any(k.startswith("assets/") for k in self.client.writes))
        pointer, _ = self.store.pointer()
        self.assertEqual(pointer["previous"], old)
        self.assertFalse(self.publish(b)["changed"])
        image = next(k for k in self.client.objects if k.startswith("assets/"))
        del self.client.objects[image]
        self.assertFalse(self.publish(b)["changed"])  # trusted single-writer fast path
        self.publish(b, verify_all=True)
        self.assertIn(image, self.client.objects)

    def test_bad_local_and_symlink_fail_before_remote(self):
        path = self.snapshot("bad")
        file = next((path / "articles").iterdir())
        file.write_bytes(b"corrupt")
        with self.assertRaises(ValueError):
            self.publish(path)
        self.assertEqual(self.client.objects, {})
        file.unlink()
        file.symlink_to(path / "manifest.json")
        with self.assertRaises(OSError):
            self.publish(path)
        self.assertEqual(self.client.objects, {})

    def test_upload_failure_preserves_pointer_and_releases_lock(self):
        self.publish(self.snapshot("a"))
        before, _ = self.store.pointer()
        b = self.snapshot("b")
        digest, _ = r2.prepare(b)
        self.client.fail_key = "manifests/" + digest + ".json"
        with self.assertRaises(ServiceError):
            self.publish(b)
        after, _ = self.store.pointer()
        self.assertEqual(before, after)
        self.assertNotIn(r2.LOCK, self.client.objects)

    def test_lock_conflict_and_pointer_cas(self):
        with self.store.locked():
            with self.assertRaisesRegex(RuntimeError, "lock exists"):
                self.publish(self.snapshot("a"))
        self.assertNotIn(r2.LOCK, self.client.objects)
        self.publish(self.snapshot("b"))
        with self.assertRaises(ServiceError):
            self.store.put(r2.POINTER, b"bad", "application/json", IfMatch='"wrong"')

    def test_remote_mismatch_fails_closed(self):
        a = self.snapshot("a")
        self.publish(a)
        image = next(k for k in self.client.objects if k.startswith("assets/"))
        self.client.objects[image]["Metadata"] = {}
        before, _ = self.store.pointer()
        with self.assertRaisesRegex(ValueError, "mismatch"):
            self.publish(a, verify_all=True)
        self.assertEqual(self.store.pointer()[0], before)

    def test_prune_grace_shared_and_reintroduced_objects(self):
        a, b, c = (self.snapshot(x) for x in ("a", "b", "c"))
        self.publish(a)
        self.publish(b)
        self.publish(c)
        start = 1_800_000_000
        with self.store.locked():
            result = r2.prune_locked(self.store, True, start)
        self.assertEqual(result["deleted"], 0)
        # Expired rollback no longer protects b, but a full grace starts when observed.
        self.clock.stop()
        later = start + r2.GRACE + 1
        with patch.object(r2.time, "time", return_value=later):
            result = r2.prune_locked(self.store, False, later)
            self.assertGreaterEqual(result["eligible"], 1)
            self.publish(a)  # resets a's candidate timestamps
            self.publish(c)
            with self.store.locked():
                result = r2.prune_locked(self.store, True, later)
            self.assertNotIn("manifests/" + r2.prepare(a)[0] + ".json", {
                key for key, stamp in r2.read_gc(self.store, later).items() if stamp < later
            })
            self.assertIn("assets/" + r2.sha(b"shared image"), self.client.objects)
            # No current or protected rollback objects are removed.
            for key in self.store.protected(self.store.pointer()[0], later):
                self.assertIn(key, self.client.objects)

    def test_prune_deletes_only_after_full_grace(self):
        a, b, c = (self.snapshot(x) for x in ("a", "b", "c"))
        a_digest = r2.prepare(a)[0]
        self.publish(a)
        self.publish(b)
        self.publish(c)
        start = 1_800_000_000
        with self.store.locked():
            r2.prune_locked(self.store, True, start)
        later = start + r2.GRACE + 1
        with patch.object(r2.time, "time", return_value=later):
            with self.store.locked():
                result = r2.prune_locked(self.store, True, later)
            self.assertGreater(result["deleted"], 0)
            self.assertNotIn("manifests/" + a_digest + ".json", self.client.objects)
            self.assertIn("assets/" + r2.sha(b"shared image"), self.client.objects)
            for key in self.store.protected(self.store.pointer()[0], later):
                self.assertIn(key, self.client.objects)

    def test_prune_refuses_missing_or_corrupt_state(self):
        with self.assertRaisesRegex(ValueError, "No current"):
            r2.prune_locked(self.store, True, 1_800_000_000)
        self.publish(self.snapshot("a"))
        pointer, _ = self.store.pointer()
        del self.client.objects["manifests/" + pointer["manifest"] + ".json"]
        with self.assertRaisesRegex(ValueError, "missing or corrupt"):
            r2.prune_locked(self.store, True, 1_800_000_000)

    @unittest.skipUnless(importlib.util.find_spec("boto3"), "boto3 not installed")
    def test_boto3_request_shape_without_network(self):
        from botocore.stub import Stubber
        env = {"R2_ACCOUNT_ID": "0" * 32, "R2_BUCKET": "test-bucket",
               "R2_ACCESS_KEY_ID": "fixture-access", "R2_SECRET_ACCESS_KEY": "fixture-secret"}
        with patch.dict(os.environ, env):
            store = r2.make_store()
        data = b"fixture"
        expected = {"Bucket": "test-bucket", "Key": r2.POINTER, "Body": data,
                    "ContentType": "application/json", "CacheControl": "private, max-age=0, must-revalidate",
                    "ContentMD5": base64.b64encode(hashlib.md5(data, usedforsecurity=False).digest()).decode(),
                    "Metadata": {"sha256": r2.sha(data)}, "IfNoneMatch": "*"}
        with Stubber(store.client) as stub:
            stub.add_response("put_object", {"ETag": '"fixture"'}, expected)
            self.assertEqual(store.put(r2.POINTER, data, "application/json", IfNoneMatch="*")["ETag"], '"fixture"')
            stub.assert_no_pending_responses()

    def test_strict_manifest_and_unknown_objects(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            r2.decode(b'{"version":1,"version":2}')
        path = self.snapshot("a")
        raw = json.loads((path / "manifest.json").read_bytes())
        raw["index"]["id"][0]["object"] = "../../secret"
        (path / "manifest.json").write_bytes(r2.encode(raw))
        with self.assertRaisesRegex(ValueError, "Invalid article"):
            self.publish(path)
        self.assertEqual(self.client.objects, {})


if __name__ == "__main__":
    unittest.main()
