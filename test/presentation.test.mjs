import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { normalize, dashboard } from "../lib/data.mjs";

const raw = JSON.parse(
  await readFile(new URL("../service-usage.json", import.meta.url), "utf8"),
);
const source = await readFile(
  new URL("../public/app.js", import.meta.url),
  "utf8",
);

// Exercise presentation functions without claiming a real browser/layout test.
function view(records, query = "") {
  const nodes = new Map();
  const document = {
    querySelector(selector) {
      if (!nodes.has(selector))
        nodes.set(selector, {
          innerHTML: "",
          textContent: "",
          value: "",
          dataset: {},
          addEventListener() {},
          showModal() {
            this.open = true;
          },
        });
      return nodes.get(selector);
    },
  };
  const context = vm.createContext({
    document,
    URLSearchParams,
    location: { search: "" },
    payload: dashboard(normalize(records), new URLSearchParams(query)),
  });
  vm.runInContext(
    source.slice(0, source.indexOf('$("#service").addEventListener')),
    context,
  );
  vm.runInContext("data = payload; render();", context);
  return { nodes, context };
}

test("missing baseline renders only the current chart; full baseline keeps comparison", () => {
  const missing = view(raw, "start=2026-10-01&end=2026-10-30");
  assert.doesNotMatch(
    missing.nodes.get("#overview-chart").innerHTML,
    /stroke-dasharray|Previous period|previous aligned day/,
  );
  const complete = view(raw, "service=search");
  assert.match(
    complete.nodes.get("#overview-chart").innerHTML,
    /stroke-dasharray/,
  );
});

test("missing metric values suppress comparisons in both totals and service detail", () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({
    date: `2026-10-${String(i + 1).padStart(2, "0")}`,
    service: "alpha",
    region: "region-1",
    requests: i === 0 ? null : 100,
    errors: 1,
    p95_ms: 100,
    cost_usd: 2,
  }));
  const { nodes, context } = view(rows);
  assert.doesNotMatch(nodes.get("#app").innerHTML, /Working normal/);
  vm.runInContext('showDetail("alpha");', context);
  assert.doesNotMatch(nodes.get("#detail-content").innerHTML, /vs prior/);
  assert.match(nodes.get("#detail-content").innerHTML, /Current period/);
});

test("normal views stay compact and service names are escaped", () => {
  const normal = view(raw, "service=auth-api&start=2026-10-17&end=2026-10-30");
  assert.match(normal.nodes.get("#app").innerHTML, /Working normal/);
  assert.doesNotMatch(
    normal.nodes.get("#app").innerHTML,
    /<section class="priority/,
  );
  const hostileName = '<img src=x onerror="alert(1)">';
  const hostile = view(
    raw.map((row) => ({
      ...row,
      service: row.service === "search" ? hostileName : row.service,
    })),
  );
  assert.doesNotMatch(hostile.nodes.get("#service-rows").innerHTML, /<img/);
  assert.match(hostile.nodes.get("#service-rows").innerHTML, /&lt;img/);
});
