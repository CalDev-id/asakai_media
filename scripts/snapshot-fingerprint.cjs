// Read-only change detection, including the moving 30-day window.
const { Client } = require("pg");
const client = new Client({ connectionString: process.env.DATABASE_URL,
  options: "-c default_transaction_read_only=on -c statement_timeout=15000" });
(async () => {
  await client.connect();
  const result = await client.query(`
    SELECT md5(
      coalesce((SELECT string_agg(md5(to_jsonb(t)::text || to_jsonb(p)::text ||
          to_jsonb(c)::text || coalesce(u.name, '')), '' ORDER BY t.id)
        FROM "PostTranslation" t JOIN "Post" p ON p.id=t."postId"
        JOIN "Category" c ON c.id=p."categoryId" JOIN "User" u ON u.id=p."authorId"
        WHERE t.status='PUBLISHED' AND NOT t."isSample" AND p."deletedAt" IS NULL
          AND t."publishedAt" BETWEEN now()-interval '30 days' AND now()), '') ||
      coalesce((SELECT string_agg(md5(to_jsonb(c)::text), '' ORDER BY c.id)
        FROM "CategoryTranslation" c), '') ||
      coalesce((SELECT string_agg(md5(to_jsonb(m)::text), '' ORDER BY m.id)
        FROM "MediaAsset" m), '')
    ) AS fingerprint`);
  console.log(result.rows[0].fingerprint);
  await client.end();
})().catch(() => { console.error("Snapshot fingerprint failed"); process.exitCode = 1; });
