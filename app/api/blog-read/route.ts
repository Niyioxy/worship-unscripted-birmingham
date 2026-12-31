import { createHmac } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  blogAuthenticated,
  blogOriginValid,
  validSlug,
} from "@/lib/blog-manager";
import { firstSlug, sourceOf } from "@/lib/blog-metrics";
import { recordRead } from "@/lib/blog-reads";
export const runtime = "nodejs";
const uuid =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const empty = (status = 204) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(req: NextRequest) {
  const h = req.headers;
  if (
    !blogOriginValid(req) ||
    !h.get("content-type")?.startsWith("application/json")
  )
    return empty(403);
  if (
    blogAuthenticated(req) ||
    h.get("dnt") === "1" ||
    h.get("sec-gpc") === "1" ||
    /bot|spider|crawler|headless|preview|slurp/i.test(h.get("user-agent") || "")
  )
    return empty();
  if (!h.has("content-length") || Number(h.get("content-length")) > 1024)
    return empty(413);
  const b = await req.json().catch(() => null);
  if (
    !b ||
    !(validSlug(b.slug) || b.slug === firstSlug) ||
    typeof b.id !== "string" ||
    !uuid.test(b.id) ||
    (b.seconds !== null &&
      (!Number.isInteger(b.seconds) || b.seconds < 0 || b.seconds > 1800)) ||
    (b.visitor !== null &&
      (typeof b.visitor !== "string" || !uuid.test(b.visitor)))
  )
    return empty(400);
  const cc = h.get("x-vercel-ip-country") || "";
  const visitor =
    b.visitor && process.env.BLOG_SESSION_SECRET
      ? createHmac("sha256", process.env.BLOG_SESSION_SECRET)
          .update("read:" + b.visitor)
          .digest("hex")
      : null;
  const source = sourceOf(
    typeof b.ref === "string" ? b.ref : "",
    req.nextUrl.hostname,
  );
  try {
    await recordRead(
      b.id,
      b.slug,
      /^[A-Z]{2}$/.test(cc) ? cc : "ZZ",
      source,
      visitor,
      b.seconds,
    );
    return empty();
  } catch {
    return empty(503);
  }
}
