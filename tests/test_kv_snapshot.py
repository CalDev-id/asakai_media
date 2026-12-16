import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import kv_snapshot as kv


class Store:
    def __init__(self):
        self.objects = {}
        self.fail = None

    def get(self, key):
        return self.objects.get(key)

    def put(self, key, value):
        if key == self.fail:
            raise RuntimeError("simulated failure")
        self.objects[key] = value

    def delete(self, key):
        self.objects.pop(key, None)


def snapshot(root, name):
    root.mkdir()
    (root / "articles").mkdir()
    (root / "assets").mkdir()
    body = json.dumps({"article": {"slug": name}}).encode()
    article = "articles/" + kv.sha(body) + ".json"
    (root / article).write_bytes(body)
    entry = {"slug": name, "object": article, "publishedAt": "2026-12-16T00:00:00Z",
             "alternates": {"id": "https://asakai.id/media/id/article/" + name + "/"}}
    (root / "manifest.json").write_text(json.dumps({"version": 1, "index": {"id": [entry], "en": []}, "images": {}}))
    return kv.prepare(root)


class PublisherTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.store = Store()
        self.state = {"version": 1, "records": {}, "day": "", "writes": 0, "deletes": 0}

    def tearDown(self):
        self.temp.cleanup()

    def run_publish(self, name, now):
        root = self.root / name
        digest, blobs = snapshot(root, name)
        return kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, now)

    def test_reference_media_reads_original_without_copying(self):
        root = self.root / "reference"
        snapshot(root, "reference")
        media = self.root / "originals"
        media.mkdir()
        name = "12345678-1234-1234-1234-123456789abc.png"
        image = b"sample image bytes"
        (media / name).write_bytes(image)
        manifest_path = root / "manifest.json"
        manifest = json.loads(manifest_path.read_text())
        manifest["images"][name] = {"size": len(image), "mime": "image/png",
                                   "sha256": kv.sha(image), "expiresAt": "2027-01-15T00:00:00Z"}
        manifest_path.write_text(json.dumps(manifest))
        digest, blobs = kv.prepare_reference(root, media)
        self.assertFalse(any((root / "assets").iterdir()))
        result = kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, 1000000, media)
        self.assertTrue(result["changed"])
        self.assertEqual(self.store.objects["assets/" + kv.sha(image)], image)

    def test_reference_media_rejects_changed_or_symlinked_original(self):
        root = self.root / "reference"
        snapshot(root, "reference")
        media = self.root / "originals"
        media.mkdir()
        name = "12345678-1234-1234-1234-123456789abc.png"
        image = b"original"
        (media / name).write_bytes(image)
        path = root / "manifest.json"
        manifest = json.loads(path.read_text())
        manifest["images"][name] = {"size": len(image), "mime": "image/png",
                                   "sha256": kv.sha(image), "expiresAt": "2027-01-15T00:00:00Z"}
        path.write_text(json.dumps(manifest))
        digest, blobs = kv.prepare_reference(root, media)
        (media / name).write_bytes(b"modified")
        with self.assertRaises(ValueError):
            kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, 1000000, media)
        self.assertNotIn("current.json", self.store.objects)
        (media / name).unlink()
        (media / name).symlink_to(path)
        with self.assertRaises(OSError):
            kv.prepare_reference(root, media)

    def test_pointer_is_last_and_only_unreferenced_copies_are_pruned(self):
        self.assertTrue(self.run_publish("first", 1000000)["changed"])
        first = set(self.state["records"])
        self.assertTrue(self.run_publish("second", 1000010)["changed"])
        self.assertTrue(first.issubset(self.store.objects))
        self.assertTrue(self.run_publish("third", 1000010 + kv.GRACE + 1)["changed"])
        self.assertTrue(first.isdisjoint(self.store.objects))
        self.assertIn("current.json", self.store.objects)

    def test_failed_pointer_leaves_no_new_current_and_retry_recovers(self):
        self.store.fail = "current.json"
        root = self.root / "first"
        digest, blobs = snapshot(root, "first")
        with self.assertRaises(RuntimeError):
            kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, 1000000)
        self.assertNotIn("current.json", self.store.objects)
        self.store.fail = None
        self.assertTrue(kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, 1000011)["changed"])
        self.assertNotIn("pending_pointer", self.state)

    def test_write_limit_defers_without_publishing_partial_snapshot(self):
        root = self.root / "first"
        digest, blobs = snapshot(root, "first")
        with patch.object(kv, "DAILY_WRITES", 2):
            result = kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, 1000000)
            self.assertTrue(result["deferred"])
            self.assertNotIn("current.json", self.store.objects)
            result = kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, 1086400)
            self.assertTrue(result["changed"])

    def test_missing_journal_refuses_cleanup(self):
        self.run_publish("first", 1000000)
        self.state["records"].clear()
        root = self.root / "second"
        digest, blobs = snapshot(root, "second")
        with self.assertRaises(ValueError):
            kv.publish(self.store, root, digest, blobs, self.state, lambda state: None, 2000000)
        self.assertIn("current.json", self.store.objects)

    def test_prune_refreshes_only_a_valid_current_snapshot(self):
        self.run_publish("first", 1000000)
        old = json.loads(self.store.objects["current.json"])
        kv.prune(self.store, self.state, lambda state: None, 1000000 + kv.REFRESH_BELOW + 1)
        new = json.loads(self.store.objects["current.json"])
        self.assertEqual(old["manifest"], new["manifest"])
        self.assertGreater(new["valid_until"], old["valid_until"])
        del self.store.objects["current.json"]
        with self.assertRaises(ValueError):
            kv.prune(self.store, self.state, lambda state: None, 2000000)


if __name__ == "__main__":
    unittest.main()
