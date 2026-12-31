export const firstSlug = "why-worship-unscripted-birmingham-exists";
export type SearchDay = {
  day: string;
  slug: string;
  clicks: number;
  impressions: number;
  position: number;
};
export type ReadDay = {
  day: string;
  slug: string;
  views: number;
  seconds: number;
  measured: number;
};
export type Split = {
  slug: string;
  kind: "source" | "country";
  label: string;
  n: number;
};
export type Report = {
  today: string;
  since: string | null;
  searchUntil: string;
  searchStatus: "ready" | "disabled" | "unavailable" | "limited";
  posts: { slug: string; title: string; published: string | null }[];
  reads: ReadDay[];
  search: SearchDay[];
  breakdown: Split[];
  unique: Record<string, number>;
};
export const dateKey = (date: Date) => date.toISOString().slice(0, 10);
export function shift(day: string, n: number) {
  return dateKey(new Date(Date.parse(day + "T00:00:00Z") + n * 86400000));
}
export function aggregate(reads: ReadDay[], search: SearchDay[]) {
  const views = reads.reduce((n, r) => n + r.views, 0),
    measured = reads.reduce((n, r) => n + r.measured, 0);
  const clicks = search.reduce((n, r) => n + r.clicks, 0),
    impressions = search.reduce((n, r) => n + r.impressions, 0);
  return {
    views,
    measured,
    seconds: measured
      ? reads.reduce((n, r) => n + r.seconds, 0) / measured
      : null,
    clicks: search.length ? clicks : null,
    impressions: search.length ? impressions : null,
    position: impressions
      ? search.reduce((n, r) => n + r.position * r.impressions, 0) / impressions
      : null,
    ctr: impressions ? (100 * clicks) / impressions : null,
  };
}
export function sourceOf(ref: string, host: string) {
  if (!ref) return "Direct / unknown";
  try {
    const h = new URL(ref).hostname;
    if (h === host) return "On site";
    if (
      /(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(
        h,
      )
    )
      return "Search";
    if (
      /(^|\.)(facebook\.com|instagram\.com|linkedin\.com|t\.co|x\.com|twitter\.com|whatsapp\.com|youtube\.com)$/.test(
        h,
      )
    )
      return "Social";
    return "Referral";
  } catch {
    return "Direct / unknown";
  }
}
