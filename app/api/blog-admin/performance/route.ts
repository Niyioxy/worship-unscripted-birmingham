import type { NextRequest } from "next/server";
import { blogBlocked, blogDb, blogReply } from "@/lib/blog-manager";
import { dateKey, shift, firstSlug, type Report } from "@/lib/blog-metrics";
import { ensureReads, scope } from "@/lib/blog-reads";
import {
  getVercelIdentityToken,
  judahArticleSearch,
} from "@/lib/judah-search-console";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const blocked = blogBlocked(req);
  if (blocked) return blocked;
  const days = Number(req.nextUrl.searchParams.get("days") || 28);
  if (![7, 28, 90].includes(days))
    return blogReply({ error: "Invalid period" }, 400);
  const today = dateKey(new Date()),
    start = shift(today, 1 - days),
    searchUntil = shift(today, -3);
  try {
    const db = blogDb();
    const pg = await db.query(
      `SELECT slug,title,status,published_at FROM public.wu_blog_posts
 WHERE status='published' OR slug=$1 ORDER BY published_at DESC NULLS LAST`,
      [firstSlug],
    );
    if (!pg.rows.some((r) => r.slug === firstSlug))
      pg.rows.push({
        slug: firstSlug,
        title: "Why Worship Unscripted Birmingham Exists",
        status: "published",
      });
    const posts = pg.rows
      .filter((r) => r.status === "published")
      .map((r) => ({
        slug: r.slug,
        title: r.title,
        published: r.published_at ? dateKey(new Date(r.published_at)) : null,
      }));
    const searchTask = judahArticleSearch(
      getVercelIdentityToken(req.headers),
      start,
      searchUntil,
    );
    await ensureReads();
    const slugs = posts.map((p) => p.slug);
    const range = [scope, start + "T00:00:00Z", slugs];
    const from =
      " FROM judah_metrics.reads WHERE scope=$1 AND started >= $2 AND slug=ANY($3::text[]) ";
    const [coverage, daily, distinct, splits, search] = await Promise.all([
      db.query("SELECT started FROM judah_metrics.coverage WHERE scope=$1", [
        scope,
      ]),
      db.query(
        `SELECT slug,to_char(started AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,count(*)::int AS views,
 coalesce(sum(seconds),0)::int AS seconds,count(seconds)::int AS measured` +
          from +
          "GROUP BY 1,2",
        range,
      ),
      db.query(
        "SELECT coalesce(slug,'*') AS slug,count(distinct visitor)::int AS n" +
          from +
          "GROUP BY GROUPING SETS ((slug),())",
        range,
      ),
      db.query(
        `WITH visits AS (SELECT slug,source,country` +
          from +
          `)
 SELECT slug,'source' AS kind,source AS label,count(*)::int AS n FROM visits GROUP BY slug,source
 UNION ALL SELECT slug,'country',country,count(*)::int FROM visits GROUP BY slug,country`,
        range,
      ),
      searchTask,
    ]);
    const report: Report = {
      today,
      searchUntil,
      posts,
      since: coverage.rows[0]?.started
        ? dateKey(coverage.rows[0].started)
        : null,
      reads: daily.rows,
      breakdown: splits.rows,
      unique: Object.fromEntries(distinct.rows.map((r) => [r.slug, r.n])),
      searchStatus: search.status,
      search: search.rows.filter((r) => slugs.includes(r.slug)),
    };
    return blogReply(report);
  } catch {
    return blogReply(
      {
        error:
          "Could not load the article report. Check the database and metrics schema permissions.",
      },
      503,
    );
  }
}
