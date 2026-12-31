const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const metrics = {};
new Function(
  "exports",
  ts.transpile(fs.readFileSync("lib/blog-metrics.ts", "utf8"), {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  }),
)(metrics);
const { aggregate, sourceOf, shift } = metrics;
test("no Google rows differ from zero clicks", () => {
  assert.equal(aggregate([], []).clicks, null);
  assert.equal(
    aggregate([], [{ clicks: 0, impressions: 5, position: 10 }]).ctr,
    0,
  );
  assert.equal(aggregate([], []).seconds, null);
});
test("weighted position, CTR and visible time", () => {
  const r = aggregate(
    [
      { views: 5, measured: 2, seconds: 30 },
      { views: 4, measured: 1, seconds: 60 },
    ],
    [
      { clicks: 2, impressions: 10, position: 1 },
      { clicks: 3, impressions: 90, position: 11 },
    ],
  );
  assert.equal(r.views, 9);
  assert.equal(r.position, 10);
  assert.equal(r.ctr, 5);
  assert.equal(r.seconds, 30);
});
test("referrer categories do not expose URLs", () => {
  assert.equal(
    sourceOf("https://www.google.com/search?q=foo", "example.org"),
    "Search",
  );
  assert.equal(sourceOf("https://example.org/blog", "example.org"), "On site");
  assert.equal(sourceOf("https://instagram.com", "example.org"), "Social");
  assert.equal(sourceOf("", "example.org"), "Direct / unknown");
});
test("reports can cross a year boundary", () =>
  assert.equal(shift("2027-01-01", -1), "2026-12-31"));
