// Read-only public endpoint. Only objects in the current, unexpired snapshot
// can be fetched. There is deliberately no write or listing endpoint.
const hash = /^[0-9a-f]{64}$/;
const keyPattern = /^(?:current\.json|manifests\/[0-9a-f]{64}\.json|articles\/[0-9a-f]{64}\.json|assets\/[0-9a-f]{64})$/;
const manifestLimit = 2 * 1024 * 1024;
const retention = 30 * 86400000;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
let loaded;

function reply(body, status, type = "application/json") {
  return new Response(body, { status, headers: { ...headers, "Content-Type": type } });
}
async function digest(bytes) {
  const value = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(value), x => x.toString(16).padStart(2, "0")).join("");
}
async function manifestFor(kv, id) {
  if (loaded?.id === id) return loaded;
  const bytes = await kv.get("manifests/" + id + ".json", { type: "arrayBuffer", cacheTtl: 60 });
  if (!bytes || bytes.byteLength > manifestLimit || await digest(bytes) !== id) throw new Error("Invalid manifest");
  const manifest = JSON.parse(new TextDecoder().decode(bytes));
  if (manifest.version !== 1 || !Array.isArray(manifest.index?.id) ||
      !Array.isArray(manifest.index?.en) || !manifest.images) throw new Error("Invalid manifest");
  const refs = new Map();
  const remember = (key, expires) => {
    if (!keyPattern.test(key) || !Number.isFinite(expires)) throw new Error("Invalid reference");
    refs.set(key, Math.max(refs.get(key) || 0, expires));
  };
  for (const row of [...manifest.index.id, ...manifest.index.en]) {
    if (!/^articles\/[0-9a-f]{64}\.json$/.test(row.object)) throw new Error("Invalid article");
    remember(row.object, Date.parse(row.publishedAt) + retention);
  }
  for (const image of Object.values(manifest.images)) {
    if (!hash.test(image.sha256)) throw new Error("Invalid image");
    remember("assets/" + image.sha256, Date.parse(image.expiresAt));
  }
  loaded = { id, bytes, refs };
  return loaded;
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const key = url.pathname.slice(1);
    if (request.method !== "GET" || url.search || !keyPattern.test(key)) return reply(null, 404);
    try {
      const pointer = await env.SNAPSHOT.get("current.json", { type: "text", cacheTtl: 30 });
      if (!pointer) return reply(null, 503);
      const current = JSON.parse(pointer);
      if (current.version !== 1 || !hash.test(current.manifest) ||
          !Number.isSafeInteger(current.valid_until) || current.valid_until * 1000 <= Date.now()) return reply(null, 503);
      if (key === "current.json") {
        // Do not expose internal garbage collection or credential information.
        return reply(JSON.stringify({ version: 1, manifest: current.manifest }), 200);
      }
      if (key.startsWith("manifests/")) {
        if (key !== "manifests/" + current.manifest + ".json") return reply(null, 404);
        const manifest = await manifestFor(env.SNAPSHOT, current.manifest);
        return reply(manifest.bytes, 200);
      }
      const manifest = await manifestFor(env.SNAPSHOT, current.manifest);
      if ((manifest.refs.get(key) || 0) <= Date.now()) return reply(null, 404);
      const value = await env.SNAPSHOT.get(key, { type: "arrayBuffer", cacheTtl: 60 });
      if (!value) return reply(null, 503);
      return reply(value, 200, key.startsWith("assets/") ? "application/octet-stream" : "application/json");
    } catch {
      return reply(null, 503);
    }
  }
};
