import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import worker from "./worker.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
function fixture(published = Date.now()) {
  const article = Buffer.from('{"article":"public"}');
  const articleKey = "articles/" + hash(article) + ".json";
  const asset = Buffer.from("image");
  const assetKey = "assets/" + hash(asset);
  const manifest = Buffer.from(JSON.stringify({ version: 1, index: {
    id: [{ object: articleKey, publishedAt: new Date(published).toISOString() }], en: []
  }, images: { image: { sha256: hash(asset), expiresAt: new Date(published + 30 * 86400000).toISOString() } } }));
  const id = hash(manifest);
  const values = new Map([
    ["current.json", Buffer.from(JSON.stringify({ version: 1, manifest: id, valid_until: Math.floor(Date.now() / 1000) + 3600 }))],
    ["manifests/" + id + ".json", manifest], [articleKey, article], [assetKey, asset]
  ]);
  const kv = { async get(key, options) {
    const value = values.get(key);
    if (!value) return null;
    return options.type === "text" ? value.toString() : Uint8Array.from(value).buffer;
  } };
  const request = (key, method = "GET") => worker.fetch(new Request("https://example.test/" + key, { method }), { SNAPSHOT: kv });
  return { request, values, id, articleKey, assetKey };
}
test("serves current public objects and rejects mutations and unknown keys", async () => {
  const f = fixture();
  for (const key of ["current.json", "manifests/" + f.id + ".json", f.articleKey, f.assetKey]) {
    assert.equal((await f.request(key)).status, 200);
  }
  assert.equal((await f.request(f.articleKey, "POST")).status, 404);
  assert.equal((await f.request("assets/" + "0".repeat(64))).status, 404);
  assert.equal((await f.request("current.json?x=1")).status, 404);
});
test("expired objects are inaccessible even if still stored", async () => {
  const f = fixture(Date.now() - 31 * 86400000);
  assert.equal((await f.request(f.articleKey)).status, 404);
  assert.equal((await f.request(f.assetKey)).status, 404);
});
test("corrupt manifests fail closed", async () => {
  const f = fixture();
  f.values.set("manifests/" + f.id + ".json", Buffer.from("{}"));
  assert.equal((await f.request(f.articleKey)).status, 503);
});
test("a stale sync is unavailable even if the objects still exist", async () => {
  const f = fixture();
  f.values.set("current.json", Buffer.from(JSON.stringify({ version: 1, manifest: f.id, valid_until: 1 })));
  assert.equal((await f.request("current.json")).status, 503);
  assert.equal((await f.request(f.articleKey)).status, 503);
});
