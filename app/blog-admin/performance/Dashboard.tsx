"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  RefreshCw,
  Download,
  BarChart3,
} from "lucide-react";
import { aggregate, shift, type Report } from "@/lib/blog-metrics";
import "./report.css";

const fmt = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("en-GB");
const time = (n: number | null) =>
  n === null
    ? "—"
    : Math.floor(Math.round(n) / 60) + "m " + (Math.round(n) % 60) + "s";
const date = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const percent = (n: number | null) => (n === null ? "—" : n.toFixed(1) + "%");
const country = (c: string) => {
  try {
    return c === "ZZ"
      ? "Unknown"
      : new Intl.DisplayNames("en", { type: "region" }).of(c) || c;
  } catch {
    return c;
  }
};
type Metric = "views" | "clicks" | "impressions";
const labels = { views: "Views", clicks: "Clicks", impressions: "Impressions" };
function advise(m: ReturnType<typeof aggregate>) {
  if ((m.impressions || 0) >= 100 && m.ctr !== null && m.ctr < 2)
    return "Check the search title and summary against the questions readers ask.";
  if (m.measured >= 10 && m.seconds !== null && m.seconds < 30)
    return "Try a shorter opening and bring the practical example forward.";
  if (m.views >= 20)
    return "Link to a related reflection at the end and compare its traffic next week.";
  if ((m.impressions || 0) >= 20)
    return "Add an internal link from a related article to help readers find this reflection.";
  return "Give this article more exposure before judging its performance.";
}
export default function Dashboard({ preview }: { preview: boolean }) {
  const [demo, setDemo] = useState(preview);
  const [days, period] = useState(28),
    [reload, refresh] = useState(0),
    [data, setData] = useState<Report | null>(null),
    [error, fail] = useState("");
  const [slug, select] = useState("*"),
    [metric, choose] = useState<Metric>("views");
  useEffect(() => {
    const ac = new AbortController();
    fail("");
    setData(null);
    if (demo) {
      void import("./sample").then((m) => {
        if (!ac.signal.aborted) setData(m.sample(days));
      });
      return () => ac.abort();
    }
    fetch("/api/blog-admin/performance?days=" + days, {
      cache: "no-store",
      signal: ac.signal,
    })
      .then(async (r) => {
        if (r.status === 401)
          throw Error("Sign in to Blog Manager to view private analytics.");
        if (!r.ok)
          throw Error(
            "Report unavailable. Please check the database connection and try again.",
          );
        const d: Report = await r.json();
        if (ac.signal.aborted) return;
        setData(d);
        select((s) => (d.posts.some((p) => p.slug === s) ? s : "*"));
      })
      .catch((e) => {
        if (!ac.signal.aborted) fail(e.message);
      });
    return () => ac.abort();
  }, [days, reload, demo]);
  const start = data ? shift(data.today, 1 - days) : "";
  return (
    <main className="wuReport">
      {preview && (
        <div
          style={{
            padding: "12px 4%",
            textAlign: "center",
            background: "#f7dfa8",
          }}
        >
          <b>
            {demo
              ? "Sample data · These numbers are illustrative."
              : "Preview environment"}
          </b>{" "}
          <button
            onClick={() => {
              setData(null);
              select("*");
              setDemo(!demo);
            }}
          >
            {demo ? "Use signed-in Preview data" : "Show sample report"}
          </button>
        </div>
      )}
      <header>
        <div className="wuWidth">
          <div className="wuRow">
            <Link href="/blog-admin">
              <ArrowLeft size={15} /> Blog Manager
            </Link>
            <span className="wuTag">JUDAH / EDITORIAL</span>
          </div>
          <div className="wuRow wuTitle">
            <h1>Blog performance</h1>
            <div className="wuControls">
              {[7, 28, 90].map((n) => (
                <button
                  key={n}
                  aria-pressed={n === days}
                  onClick={() => period(n)}
                >
                  {n} days
                </button>
              ))}
              <button
                title="Refresh report"
                aria-label="Refresh report"
                onClick={() => refresh((n) => n + 1)}
              >
                <RefreshCw size={15} />
              </button>
            </div>
          </div>
          <div className="wuRow">
            <p>
              {data
                ? date(start) +
                  " – " +
                  date(data.today) +
                  " " +
                  data.today.slice(0, 4) +
                  "  ·  " +
                  data.posts.length +
                  " published articles"
                : "Worship Unscripted Birmingham"}
            </p>
            {data && (
              <select
                aria-label="Inspect article"
                value={slug}
                onChange={(e) => select(e.target.value)}
              >
                <option value="*">All articles</option>
                {data.posts.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {p.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </header>
      <div className="wuWidth">
        {error ? (
          <section role="alert">
            {error} <Link href="/blog-admin">Open Blog Manager</Link>
          </section>
        ) : !data ? (
          <section role="status">Loading the latest figures…</section>
        ) : (
          <ReportView
            {...{ data, days, start, slug, select, metric, choose, demo }}
          />
        )}
      </div>
    </main>
  );
}
function ReportView({
  demo,
  data,
  days,
  start,
  slug,
  select,
  metric,
  choose,
}: {
  demo: boolean;
  data: Report;
  days: number;
  start: string;
  slug: string;
  select: (s: string) => void;
  metric: Metric;
  choose: (m: Metric) => void;
}) {
  const matches = (r: { slug: string }) => slug === "*" || r.slug === slug;
  const reads = data.reads.filter(matches),
    search = data.search.filter(matches);
  const sum = aggregate(reads, search);
  const posts = data.posts
    .map((p) => ({
      ...p,
      ...aggregate(
        data.reads.filter((r) => r.slug === p.slug),
        data.search.filter((r) => r.slug === p.slug),
      ),
    }))
    .sort((a, b) => (b[metric] ?? -1) - (a[metric] ?? -1) || b.views - a.views);
  const selected = posts.find((p) => p.slug === slug);
  const coverage = data.since;
  const stats = [
    ["Page views", coverage ? fmt(sum.views) : "—", "Visible page opens"],
    [
      "Unique browsers",
      coverage ? fmt(data.unique[slug] || 0) : "—",
      "Opted in only",
    ],
    [
      "Avg. visible time",
      time(sum.seconds),
      fmt(sum.measured) + " timed views",
    ],
    ["Google clicks", fmt(sum.clicks), fmt(sum.impressions) + " impressions"],
    [
      "Search CTR",
      percent(sum.ctr),
      "Avg. position " + (sum.position?.toFixed(1) ?? "—"),
    ],
  ];
  const step = days === 7 ? 1 : 7;
  const points = Array.from({ length: Math.ceil(days / step) }, (_, i) => {
    const a = shift(start, i * step),
      b = shift(a, Math.min(step, days - i * step) - 1);
    const within = (r: { day: string }) => r.day >= a && r.day <= b;
    const value = aggregate(reads.filter(within), search.filter(within))[
      metric
    ];
    return {
      a,
      b,
      n: metric === "views" && (!coverage || b < coverage) ? null : value,
    };
  });
  const peak = Math.max(1, ...points.map((p) => p.n || 0));
  const breakdown = (kind: "country" | "source") => {
    const counts = new Map<string, number>();
    data.breakdown
      .filter((r) => matches(r) && r.kind === kind)
      .forEach((r) => counts.set(r.label, (counts.get(r.label) || 0) + r.n));
    return (
      <section key={kind}>
        <h2>{kind === "source" ? "Traffic sources" : "Top countries"}</h2>
        {!counts.size ? (
          <p>No recorded visits in this selection.</p>
        ) : (
          Array.from(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([k, n]) => (
              <div className="wuBar" key={k}>
                <span>{kind === "source" ? k : country(k)}</span>
                <div>
                  <i style={{ width: (100 * n) / sum.views + "%" }} />
                </div>
                <b>{fmt(n)}</b>
              </div>
            ))
        )}
      </section>
    );
  };
  const ranked = posts.filter(
    (p) => p[metric] !== null && (metric !== "views" || coverage),
  );
  const compare =
    ranked.length > 1 &&
    ranked[0][metric] !== ranked[ranked.length - 1][metric];
  const columns = [
    "Article",
    "Views",
    "Opted-in browsers",
    "Avg visible time",
    "Clicks",
    "Impressions",
    "CTR",
    "Avg position",
  ];
  const row = (p: (typeof posts)[number]) => [
    coverage ? fmt(p.views) : "—",
    coverage ? fmt(data.unique[p.slug] || 0) : "—",
    time(p.seconds),
    fmt(p.clicks),
    fmt(p.impressions),
    percent(p.ctr),
    p.position?.toFixed(1) ?? "—",
  ];
  function download() {
    const rows = [
      ["From", "Through", "Google through", ...columns, "URL"],
      ...posts.map((p) => [
        start,
        data.today,
        data.searchUntil,
        p.title,
        ...row(p),
        location.origin + "/blog/" + p.slug,
      ]),
    ];
    if (demo) rows.unshift(["SAMPLE ONLY - fictional figures"]);
    const csv = rows
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              (/^[\s]*[=+@-]/.test(v) ? "'" : "") +
              v.replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv" }),
    );
    a.download =
      (demo ? "sample-" : "") + "judah-" + days + "d-" + data.today + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <>
      <div className="wuStats">
        {stats.map(([label, value, sub]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      <div className="wuNote">
        {coverage
          ? "Site measurement began " + date(coverage) + "."
          : "No site visits recorded yet. Tracking begins with the first measured visit."}{" "}
        {data.searchStatus === "ready"
          ? "Google Search data through " + date(data.searchUntil) + "."
          : data.searchStatus === "limited"
            ? "Google returned a partial report."
            : data.searchStatus === "disabled"
              ? "Google page reporting is not configured."
              : "Google page report unavailable. Check the Search Console connection."}{" "}
        A dash means no data.
      </div>
      <section>
        <div className="wuRow">
          <h2>{step === 1 ? "Daily" : "Weekly"} trend</h2>
          <div className="wuControls">
            {(Object.keys(labels) as Metric[]).map((k) => (
              <button
                key={k}
                aria-pressed={metric === k}
                onClick={() => choose(k)}
              >
                {labels[k]}
              </button>
            ))}
          </div>
        </div>
        <p>{selected?.title || "All published articles"}</p>
        {points.every((p) => p.n === null) ? (
          <div className="wuEmpty">
            <BarChart3 />
            No {labels[metric].toLowerCase()} data for this period.
          </div>
        ) : (
          <div className="wuPlot">
            {points.map((p) => (
              <div
                key={p.a}
                title={date(p.a) + " – " + date(p.b) + ": " + fmt(p.n)}
              >
                <b>{fmt(p.n)}</b>
                <i
                  style={{
                    height: Math.max(2, (105 * (p.n || 0)) / peak),
                    opacity: p.n === null ? 0.18 : 1,
                  }}
                />
                <small>{date(p.a)}</small>
              </div>
            ))}
          </div>
        )}
      </section>
      <section>
        <div className="wuRow">
          <h2>Article comparison</h2>
          <button onClick={download}>
            <Download size={15} /> Export CSV
          </button>
        </div>
        <p>
          Sorted by {labels[metric].toLowerCase()}. Select a title to filter
          charts. The arrow opens the article.
        </p>
        <div className="wuScroll">
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.slug} className={slug === p.slug ? "chosen" : ""}>
                  <td>
                    <div>
                      <button
                        onClick={() => select(slug === p.slug ? "*" : p.slug)}
                        aria-pressed={slug === p.slug}
                      >
                        {p.title}
                      </button>
                      <a
                        href={"/blog/" + p.slug}
                        aria-label={"Read " + p.title}
                        target="_blank"
                        rel="noopener"
                      >
                        <ArrowUpRight size={17} />
                      </a>
                    </div>
                    <small>
                      {p.published
                        ? date(p.published) + " " + p.published.slice(0, 4)
                        : "Original reflection"}
                      {compare && p[metric] === ranked[0][metric]
                        ? " · Highest " + labels[metric].toLowerCase()
                        : compare &&
                            p[metric] === ranked[ranked.length - 1][metric]
                          ? " · Lowest " + labels[metric].toLowerCase()
                          : ""}
                    </small>
                  </td>
                  {row(p).map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="wuPair">
        {breakdown("source")}
        {breakdown("country")}
      </div>
      <section className="wuGuide">
        <h2>Editorial suggestions</h2>
        {posts.filter(matches).map((p) => (
          <div key={p.slug}>
            <b>{p.title}</b>
            <p>{advise(p)}</p>
          </div>
        ))}
      </section>
      <footer>
        Site dates use UTC. Google uses Pacific dates and omits the latest two
        days and today. Totals cover available days only. Visible time is capped
        at 30 minutes per view and may include idle time. Unique counts cover
        consenting browsers, not individual people. Signed-in editors are
        excluded.
      </footer>
    </>
  );
}
