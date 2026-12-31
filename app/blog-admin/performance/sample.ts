import { dateKey, firstSlug, shift, type Report } from "@/lib/blog-metrics";
// Illustrative figures, available only in the Preview UI. No connection to Neon or Google.
export function sample(days: number): Report {
  const today = dateKey(new Date());
  const posts = [
    {
      slug: firstSlug,
      title: "Why Worship Unscripted Birmingham Exists",
      published: null,
    },
    {
      slug: "making-room-lonely-neighbour-christmas-hospitality-11",
      title: "Making Room for a Lonely Neighbour at Christmas",
      published: null,
    },
    {
      slug: "the-power-of-authentic-worship-beyond-music-and-performance",
      title: "The Power of Authentic Worship: Beyond Music and Performance",
      published: null,
    },
  ];
  const data: Report = {
    today,
    since: shift(today, -89),
    searchUntil: shift(today, -3),
    posts,
    reads: [],
    search: [],
    breakdown: [],
    unique: { "*": 0 },
    searchStatus: "ready",
  };
  posts.forEach(({ slug }, i) => {
    let total = 0;
    for (let n = 0; n < days; n++) {
      const day = shift(today, -n),
        views =
          2 + i * 2 + (((90 - n) * (i + 5)) % 7) + Math.floor((90 - n) / 16);
      total += views;
      data.reads.push({
        slug,
        day,
        views,
        measured: views - 1,
        seconds: (views - 1) * [69, 105, 23][i],
      });
      if (n >= 3)
        data.search.push({
          slug,
          day,
          clicks: [0, 2, 1][i],
          impressions: views * 3,
          position: [18, 6, 11][i],
        });
    }
    data.unique[slug] = Math.floor(total * 0.41);
    data.unique["*"] += Math.floor(total * 0.34);
    for (const kind of ["source", "country"] as const) {
      const names =
        kind === "country"
          ? ["GB", "NG", "US", "CA"]
          : ["Search", "Direct / unknown", "Social", "Referral"];
      let left = total;
      names.forEach((label, j) => {
        const n =
          j === 3 ? left : Math.floor(total * [0.42 + 0.03 * i, 0.25, 0.17][j]);
        left -= n;
        data.breakdown.push({ kind, slug, label, n });
      });
    }
  });
  return data;
}
