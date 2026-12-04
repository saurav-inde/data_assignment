import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { normalize, summarize, dashboard } from "../lib/data.mjs";
import { createHandler } from "../lib/handler.mjs";
const raw = JSON.parse(
  await readFile(new URL("../service-usage.json", import.meta.url), "utf8"),
);
const row = {
  date: "2026-10-01",
  service: "alpha",
  region: "region-1",
  requests: 100,
  errors: 10,
  p95_ms: 100,
  cost_usd: 2,
};
test("identical rows count once even with different property order", () => {
  const model = normalize([
    row,
    {
      cost_usd: 2,
      p95_ms: 100,
      errors: 10,
      requests: 100,
      region: "region-1",
      service: "alpha",
      date: "2026-10-01",
    },
  ]);
  assert.equal(model.rows.length, 1);
  assert.equal(summarize(model.rows).requests, 100);
  assert.equal(model.issues[0].type, "duplicate");
});
test("error rate is traffic-weighted, not mean of percentages", () => {
  assert.equal(
    summarize([row, { ...row, requests: 900, errors: 0 }]).errorRate,
    1,
  );
  assert.equal(summarize([{ ...row, requests: 0, errors: 0 }]).errorRate, null);
  assert.equal(summarize([]).cost, null);
});
test("invalid individual metrics preserve valid measurements", () => {
  const model = normalize([{ ...row, p95_ms: null, cost_usd: -2 }]);
  const totals = summarize(model.rows);
  assert.equal(totals.requests, 100);
  assert.equal(totals.meanDailyP95, null);
  assert.equal(totals.cost, null);
  assert.equal(model.issues.length, 2);
});
test("canonical service collisions exclude both rows instead of guessing identity", () => {
  const model = normalize([row, { ...row, service: "Alpha", requests: 900 }]);
  assert.deepEqual(model.services, ["alpha"]);
  assert.equal(model.rows.length, 0);
  assert.ok(model.issues.some((i) => i.type === "conflict"));
});
test("fixture normalization explains actual anomalies without mutating source", () => {
  const before = JSON.stringify(raw),
    model = normalize(raw);
  assert.equal(model.sourceCount, 241);
  assert.equal(model.rows.length, 238);
  assert.equal(model.services.length, 8);
  assert.equal(model.issues.filter((i) => i.type === "duplicate").length, 1);
  assert.equal(model.issues.filter((i) => i.type === "p95_ms").length, 2);
  assert.equal(JSON.stringify(raw), before);
});
test("search is correctly prioritized using complete seven-day periods", () => {
  const result = dashboard(normalize(raw)),
    search = result.services.find((s) => s.name === "search");
  assert.equal(result.range.start, "2026-10-24");
  assert.equal(result.range.previousStart, "2026-10-17");
  assert.equal(search.current.requests, 1564182);
  assert.equal(search.previous.requests, 1605568);
  assert.ok(Math.abs(search.current.errorRate - 2.695) < 0.001);
  assert.equal(search.status, "investigate");
  assert.equal(result.services[0].name, "search");
  assert.equal(
    result.services.find((s) => s.name === "web-gateway").comparisonComplete,
    false,
  );
});
test("full-range view does not invent a baseline or alert", () => {
  const result = dashboard(
    normalize(raw),
    new URLSearchParams("start=2026-10-01&end=2026-10-30"),
  );
  assert.equal(result.range.comparisonComplete, false);
  assert.equal(result.previous.requests, null);
  assert.ok(result.services.every((s) => s.status !== "investigate"));
});
test("service filter controls aggregates, daily records, and issue scope", () => {
  const result = dashboard(
    normalize(raw),
    new URLSearchParams("service=search&start=2026-10-01&end=2026-10-30"),
  );
  assert.equal(result.services.length, 1);
  assert.ok(result.records.every((r) => r.service === "search"));
  assert.ok(result.issues.every((r) => r.service === "search"));
  assert.equal(result.current.costRows, 29);
});
test("new services and additional regions are discovered without UI configuration", () => {
  const model = normalize([
    row,
    { ...row, service: "new-service" },
    { ...row, service: "new-service", region: "region-2" },
  ]);
  const result = dashboard(
    model,
    new URLSearchParams("start=2026-10-01&end=2026-10-01"),
  );
  const service = result.services.find((s) => s.name === "new-service");
  assert.equal(service.expected, 2);
  assert.equal(service.current.requests, 200);
  assert.equal(service.complete, true);
});
test("invalid ranges and unknown services return useful API errors", async () => {
  const handle = createHandler(raw, { "/": { body: "ok", type: "text/html" } });
  for (const query of [
    "start=2026-02-30",
    "start=2026-10-30&end=2026-10-01",
    "service=unknown",
  ]) {
    const response = await handle(
      new Request("http://localhost/api/dashboard?" + query),
    );
    assert.equal(response.status, 400);
    assert.ok((await response.json()).error);
  }
  assert.equal(
    (await handle(new Request("http://localhost/api/dashboard"))).status,
    200,
  );
  assert.equal(
    (await handle(new Request("http://localhost/missing"))).status,
    404,
  );
  assert.equal(
    (
      await handle(
        new Request("http://localhost/api/dashboard", { method: "POST" }),
      )
    ).status,
    405,
  );
});
test("incomplete error measurements cannot trigger a confident alert", () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({
    ...row,
    date: `2026-10-${String(i + 1).padStart(2, "0")}`,
    errors: i < 7 ? 1 : 20,
  }));
  rows[13].errors = null;
  const result = dashboard(normalize(rows));
  assert.notEqual(result.services[0].status, "investigate");
  assert.equal(result.current.errorRows, 6);
});
test("a newly supplied short dataset defaults to its available range", () => {
  const result = dashboard(normalize([row]));
  assert.equal(result.range.start, "2026-10-01");
  assert.equal(result.range.end, "2026-10-01");
});
