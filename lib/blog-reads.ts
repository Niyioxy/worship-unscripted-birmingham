import { blogDb } from "./blog-manager";
import { firstSlug } from "./blog-metrics";

// Isolate preview traffic even when Neon credentials are shared.
export const scope = process.env.VERCEL_ENV || "local";
export const schema = [
  "CREATE SCHEMA IF NOT EXISTS judah_metrics",
  "CREATE TABLE IF NOT EXISTS judah_metrics.coverage (scope text primary key, started timestamptz not null default now())",
  `CREATE TABLE IF NOT EXISTS judah_metrics.reads(
 scope text not null, id uuid not null, slug varchar(120) not null, started timestamptz not null default now(),
 country char(2) not null, source varchar(24) not null, visitor varchar(64), seconds integer,
 primary key(scope,id))`,
  "CREATE INDEX IF NOT EXISTS judah_read_date ON judah_metrics.reads(scope,started)",
];
let init: Promise<void> | undefined;
async function provision() {
  const c = await blogDb().connect();
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(53190418)");
    for (const sql of schema) await c.query(sql);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}
export function ensureReads() {
  return (init ??= provision().catch((e) => {
    init = undefined;
    throw e;
  }));
}
export const saveRead = `WITH saved AS (
 INSERT INTO judah_metrics.reads AS r(scope,id,slug,country,source,visitor,seconds)
 SELECT $1::text,$2::uuid,$3::text,$4::text,$5::text,$6::text,$7::int
 WHERE EXISTS (SELECT 1 FROM public.wu_blog_posts WHERE slug=$3 AND status='published')
 OR ($3::text=$8::text AND NOT EXISTS(SELECT 1 FROM public.wu_blog_posts WHERE slug=$8))
 ON CONFLICT(scope,id) DO UPDATE SET seconds=greatest(r.seconds,excluded.seconds),
 visitor=coalesce(r.visitor,excluded.visitor)
 WHERE r.slug=excluded.slug AND r.started>now()-interval '1 day'
 RETURNING scope)
 INSERT INTO judah_metrics.coverage(scope) SELECT scope FROM saved ON CONFLICT DO NOTHING`;
export async function recordRead(
  id: string,
  slug: string,
  country: string,
  source: string,
  visitor: string | null,
  seconds: number | null,
) {
  await ensureReads();
  await blogDb().query(saveRead, [
    scope,
    id,
    slug,
    country,
    source,
    visitor,
    seconds,
    firstSlug,
  ]);
  if (Math.random() < 0.02)
    await blogDb().query(
      "DELETE FROM judah_metrics.reads WHERE scope=$1 AND started<now()-interval '93 days'",
      [scope],
    );
}
