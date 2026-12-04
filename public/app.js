const $ = (s) => document.querySelector(s);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const number = (n, d = 0) =>
  n === null || n === undefined
    ? "—"
    : new Intl.NumberFormat("en-US", {
        maximumFractionDigits: d,
        minimumFractionDigits: d,
      }).format(n);
const compact = (n) =>
  n === null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 2,
      }).format(n);
const money = (n) =>
  n === null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(n);
const pct = (n) => (n === null ? "—" : `${number(n, 2)}%`);
const shortDate = (d) =>
  new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(d + "T00:00:00Z"));
const shift = (d, n) =>
  new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
let data,
  selectedDays = 7,
  selectedMetric = "errorRate",
  detailMetric = "errorRate",
  tableMetric = "errorRate",
  query = "",
  sort = "priority",
  requestId = 0;
const initialService =
  new URLSearchParams(location.search).get("service") || "";
const delta = (a, b) =>
  a === null || b === null || b === 0 ? null : ((a - b) / b) * 100;
const change = (n, suffix = "%") =>
  n === null ? "No baseline" : `${n > 0 ? "+" : ""}${number(n, 1)}${suffix}`;
function linePath(values, width, height, max) {
  let drawing = false;
  return values
    .map((v, i) => {
      if (v === null) {
        drawing = false;
        return "";
      }
      const p = `${((i * width) / Math.max(values.length - 1, 1)).toFixed(2)},${(height - (v / max) * height).toFixed(2)}`;
      const cmd = drawing ? "L" : "M";
      drawing = true;
      return cmd + p;
    })
    .join(" ");
}
function spark(values, color = "var(--blue)", className = "spark") {
  const max = Math.max(...values.filter((v) => v !== null), 0.01) * 1.1;
  return /* HTML */ `<svg
    class="${className}"
    viewBox="0 0 100 32"
    role="img"
    aria-label="Trend across selected period"
  >
    <path d="M0 31H100" stroke="#e9edf3" />
    <path
      d="${linePath(values, 100, 28, max)}"
      fill="none"
      stroke="${color}"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>`;
}
function chart(current, previous, metric, complete = true) {
  const label = {
      errorRate: "Error rate (%)",
      meanDailyP95: "Mean daily p95 (ms)",
      requests: "Requests",
      cost: "Validated spend ($)",
    }[metric],
    a = current.map((r) => r[metric]),
    b = previous.map((r) => r[metric]);
  const compare =
    complete &&
    previous.length === current.length &&
    previous.length > 0 &&
    b.every((v) => v !== null);
  const max =
      Math.max(...a.filter((v) => v !== null), ...(compare ? b : []), 0.01) *
      1.15,
    w = 780,
    h = 160,
    left = 60,
    top = 15;
  let grid = "";
  for (let i = 0; i < 4; i++) {
    const y = top + h - (i * h) / 3;
    grid += `<line class="grid" x1="${left}" x2="${left + w}" y1="${y}" y2="${y}"/><text x="${left - 12}" y="${y + 4}" text-anchor="end">${metric === "errorRate" ? number((max * i) / 3, 1) : compact((max * i) / 3)}</text>`;
  }
  const dots = a
    .map((v, i) =>
      v === null
        ? ""
        : `<circle cx="${left + (i * w) / Math.max(a.length - 1, 1)}" cy="${top + h - (v / max) * h}" r="3.8" fill="var(--blue)" stroke="white" stroke-width="1.5"><title>${esc(shortDate(current[i].date))}: ${number(v, metric === "errorRate" ? 2 : 0)}${metric === "errorRate" ? "%" : ""}${compare ? `; previous aligned day: ${number(b[i], metric === "errorRate" ? 2 : 0)}` : ""}</title></circle>`,
    )
    .join("");
  const ticks = [...new Set([0, Math.floor((a.length - 1) / 2), a.length - 1])]
    .map(
      (i) =>
        `<text x="${left + (i * w) / Math.max(a.length - 1, 1)}" y="201" text-anchor="${i === 0 ? "start" : i === a.length - 1 ? "end" : "middle"}">${shortDate(current[i].date)}</text>`,
    )
    .join("");
  return /* HTML */ `<svg
      class="chart-svg"
      viewBox="0 0 860 215"
      role="img"
      aria-label="${label}: ${compare
        ? "selected period in blue compared with previous period in dashed gray"
        : "current period only"}. Daily values available in records."
    >
      ${grid}
      <g transform="translate(${left},${top})">
        ${compare
          ? `<path d="${linePath(b, w, h, max)}" fill="none" stroke="#96a6b9" stroke-width="2" stroke-dasharray="5 5"/>`
          : ""}
        <path
          d="${linePath(a, w, h, max)}"
          fill="none"
          stroke="var(--blue)"
          stroke-width="2.5"
          stroke-linejoin="round"
        />
      </g>
      ${dots}${ticks}
    </svg>
    <div class="trend-bottom">
      <div class="table-legend">
        <span><i class="legend-line"></i>Selected period</span>${compare
          ? `<span><i class="legend-line dashed"></i>Previous period</span>`
          : ""}
      </div>
      <span class="chart-note"
        >${metric === "meanDailyP95"
          ? "Mean of daily measurements · not a pooled p95"
          : compare
            ? "Periods aligned by day position · hover a point for values"
            : "Current period · hover a point for values"}</span
      >
    </div>`;
}
function metricCard(
  title,
  value,
  difference,
  { bad = false, note = "", partial = false } = {},
) {
  const comparison =
    difference === "Comparison partial"
      ? "Current period"
      : `${difference} vs prior`;
  return /* HTML */ `<article class="metric">
    <span class="metric-top"
      >${title}${partial
        ? ' <span class="metric-caveat">· partial</span>'
        : ""}</span
    ><strong class="metric-value numeric">${value}</strong
    ><span class="metric-bottom ${bad ? "bad" : ""}" title="${esc(note)}"
      >${comparison}</span
    >
  </article>`;
}
function render() {
  const currentComplete = data.services.every((s) => s.complete),
    baselineComplete =
      data.range.comparisonComplete &&
      data.services.every((s) => s.comparisonComplete),
    canCompare = currentComplete && baselineComplete;
  const flagged = data.services.filter((s) => s.status === "investigate"),
    lead = flagged[0],
    hasRows = data.current.rows > 0;
  $("#asof").textContent =
    shortDate(data.available.end) + ", " + data.available.end.slice(0, 4);
  $("#period-caption").innerHTML =
    `<strong>${shortDate(data.range.start)} – ${shortDate(data.range.end)}</strong>${baselineComplete ? `<span>Compared with ${shortDate(data.range.previousStart)} – ${shortDate(data.range.previousEnd)}</span>` : ""}`;
  const requestsComplete =
      currentComplete && hasMeasurements(data.current, "requests"),
    previousRequestsComplete =
      baselineComplete && hasMeasurements(data.previous, "requests");
  const errorComplete =
      currentComplete && hasMeasurements(data.current, "errorRate"),
    previousErrorComplete =
      baselineComplete && hasMeasurements(data.previous, "errorRate");
  const errChange =
    errorComplete &&
    previousErrorComplete &&
    data.current.errorRate !== null &&
    data.previous.errorRate !== null
      ? data.current.errorRate - data.previous.errorRate
      : null;
  const costComplete = currentComplete && hasMeasurements(data.current, "cost"),
    prevCostComplete =
      baselineComplete && hasMeasurements(data.previous, "cost");
  const metrics = /* HTML */ `<section
    class="metrics"
    aria-label="Period totals"
  >
    ${metricCard(
      "Requests",
      compact(data.current.requests),
      requestsComplete && previousRequestsComplete
        ? change(delta(data.current.requests, data.previous.requests))
        : "Comparison partial",
      {
        partial: !requestsComplete,
        note:
          "Prior: " +
          compact(data.previous.requests) +
          (baselineComplete ? "" : " · partial"),
      },
    )}${metricCard(
      "Error rate",
      pct(data.current.errorRate),
      errChange !== null ? change(errChange, " pp") : "Comparison partial",
      {
        bad: errChange !== null && errChange >= 0.3,
        partial: !errorComplete,
        note:
          "Prior: " +
          pct(data.previous.errorRate) +
          (previousErrorComplete ? "" : " · partial"),
      },
    )}${metricCard(
      "Validated spend",
      money(data.current.cost),
      costComplete && prevCostComplete
        ? change(delta(data.current.cost, data.previous.cost))
        : "Comparison partial",
      {
        partial: !costComplete,
        note:
          "Prior: " +
          money(data.previous.cost) +
          (prevCostComplete ? "" : " · partial"),
      },
    )}
  </section>`;
  const brief = lead
    ? `<section class="priority" aria-label="Investigation priority"><div class="priority-copy"><span class="priority-label">${flagged.length === 1 ? "YOUR NEXT INVESTIGATION" : `${flagged.length} SERVICES NEED A LOOK · START HERE`}</span><h2>Look into <span>${esc(lead.name)}.</span></h2><p>Errors increased${lead.previous.errorRate > 0 ? ` ${number(lead.current.errorRate / lead.previous.errorRate, 1)}×` : ""}${lead.current.requests < lead.previous.requests ? ", despite lower traffic" : ""}.</p><button class="button" data-inspect="${esc(lead.name)}">Review the evidence</button></div><div class="priority-visual"><div class="priority-numbers"><div><span>Previous error rate</span><strong>${pct(lead.previous.errorRate)}</strong></div><div><span>Selected period</span><strong class="bad">${pct(lead.current.errorRate)}</strong></div></div>${spark(
        lead.series.map((r) => r.errorRate),
        "var(--red)",
        "priority-spark",
      )}<div class="priority-axis"><span>${shortDate(data.range.start)}</span><span>Daily error rate</span><span>${shortDate(data.range.end)}</span></div></div></section>`
    : `<p class="period-status ${canCompare && errorComplete && previousErrorComplete ? "normal" : ""}">${!hasRows ? "No usable records" : canCompare && errorComplete && previousErrorComplete ? "Working normal" : "Current period only"}</p>`;
  $("#app").innerHTML =
    `${brief}${metrics}<section class="services-section" aria-labelledby="services-title"><div class="section-heading"><h2 id="services-title">Services <span class="count">${data.services.length}</span></h2><div class="section-actions"><label class="search-wrap"><span class="sr-only">Search service names</span><input id="search" type="search" placeholder="Find a service…" value="${esc(query)}"></label><label><span class="sr-only">Sort services</span><select id="sort"><option value="priority">Priority first</option><option value="errors">Highest error rate</option><option value="cost">Highest spend</option><option value="requests">Most traffic</option><option value="name">Service name</option></select></label></div></div><div class="table-toolbar">${tableTabs()}<span >Select a service to investigate</span></div><div class="service-panel"><div class="table-scroll"><table class="service-table"><thead><tr><th scope="col">Service</th><th scope="col" id="measure-heading">Error rate</th><th scope="col">vs previous period</th><th scope="col" id="visual-heading">Daily trend</th></tr></thead><tbody id="service-rows"></tbody></table></div></div><p class="table-footnote" id="table-footnote"></p></section><section class="supporting-details" aria-label="Trends and data notes"><details class="explore-period" ${!baselineComplete ? "open" : ""}><summary><span>Explore period trends</span><span class="disclosure-hint">Traffic, reliability & spend</span></summary><section class="chart-panel"><div class="section-heading"><h2 id="overview-chart-title">Period trends</h2>${chartTabs(selectedMetric, "overview")}</div><div id="overview-chart"></div></section></details>${qualityHTML()}</section>`;
  $("#sort").value = sort;
  renderRows();
  renderOverview();
  $("#export").disabled = !hasRows;
  $("#search").addEventListener("input", (event) => {
    query = event.target.value;
    renderRows();
  });
  $("#sort").addEventListener("change", (event) => {
    sort = event.target.value;
    renderRows();
  });
}
function tableTabs() {
  return /* HTML */ `<div
    class="measure-tabs"
    role="group"
    aria-label="Service comparison metric"
  >
    ${[
      ["errorRate", "Reliability"],
      ["meanDailyP95", "Latency"],
      ["requests", "Traffic"],
      ["cost", "Spend"],
    ]
      .map(
        ([key, label]) =>
          `<button data-table-metric="${key}" class="${tableMetric === key ? "active" : ""}" aria-pressed="${tableMetric === key}">${label}</button>`,
      )
      .join("")}
  </div>`;
}
function qualityHTML() {
  const gaps = data.services.filter(
      (s) => !s.complete || !s.comparisonComplete,
    ),
    count = data.issues.length + gaps.length;
  return /* HTML */ `<details class="quality">
    <summary>
      <strong>Data notes</strong
      ><span class="quality-count"
        >${count
          ? `${count} notes across selected and comparison periods`
          : "No exceptions in these periods"}</span
      >
    </summary>
    <div class="quality-content">
      <p>
        Source records are preserved. Missing values are never zero-filled.
        Notes include both periods so you can judge the comparison.
      </p>
      ${gaps
        .map(
          (s) =>
            `<div class="quality-item"><span>Coverage</span><strong>${esc(s.name)}</strong><span>${s.current.rows}/${s.expected} records in selected period; ${s.previous.rows}/${s.expected} in previous period. Missing records do not imply zero activity.</span></div>`,
        )
        .join("")}${data.issues
        .map(
          (i) =>
            `<div class="quality-item"><span>${esc(shortDate(i.date))}</span><strong>${esc(i.service)}</strong><span>${esc(i.message)}</span></div>`,
        )
        .join("")}${!count
        ? "<p>All expected service/region/day records and measurements are available for this view.</p>"
        : ""}<button class="text-button" data-methods>
        Read calculation and cleaning rules
      </button>
    </div>
  </details>`;
}
function renderRows() {
  let rows = data.services.filter((s) =>
    s.name.includes(query.toLowerCase().trim()),
  );
  if (sort !== "priority")
    rows = [...rows].sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : (b.current[
            { errors: "errorRate", cost: "cost", requests: "requests" }[sort]
          ] ?? -Infinity) -
          (a.current[
            { errors: "errorRate", cost: "cost", requests: "requests" }[sort]
          ] ?? -Infinity),
    );
  const key = tableMetric,
    labels = {
      errorRate: "Error rate",
      meanDailyP95: "Mean daily p95",
      requests: "Requests",
      cost: "Validated spend",
    };
  const format = (n) =>
    key === "errorRate"
      ? pct(n)
      : key === "meanDailyP95"
        ? `${number(n)} ms`
        : key === "cost"
          ? money(n)
          : compact(n);
  const isBar = key === "requests" || key === "cost",
    anyComparison = data.services.some((s) => hasComparison(s, key)),
    max = Math.max(
      ...data.services.flatMap((s) => [
        s.current[key] || 0,
        hasComparison(s, key) ? s.previous[key] || 0 : 0,
      ]),
      1,
    );
  $("#measure-heading").textContent = labels[key];
  $("#visual-heading").textContent = isBar
    ? anyComparison
      ? "Period comparison"
      : "Selected period"
    : "Daily trend";
  $("#table-footnote").innerHTML = isBar
    ? `<i class="legend-bar"></i>Selected period ${anyComparison ? '<i class="legend-marker"></i>Previous period' : ""}<span>Shared scale across services</span>`
    : key === "meanDailyP95"
      ? "Mean of daily p95 values, not pooled p95. Trend lines use individual scales."
      : "Changes in percentage points (pp). Trend lines use individual scales.";
  $("#service-rows").innerHTML = rows.length
    ? rows
        .map((s) => {
          const complete = s.complete && hasMeasurements(s.current, key),
            previousComplete = hasComparison(s, key);
          const diff =
            complete && previousComplete
              ? key === "errorRate"
                ? s.delta
                : delta(s.current[key], s.previous[key])
              : null;
          const worse =
            diff !== null &&
            ((key === "errorRate" && diff >= 0.3) ||
              (key === "meanDailyP95" && diff >= 25));
          const visual = isBar
            ? `<div class="volume-track" role="img" aria-label="${esc(labels[key])}: selected ${format(s.current[key])}; previous ${format(s.previous[key])}${previousComplete ? "" : " (partial)"}"><span class="fill" style="width:${((s.current[key] || 0) / max) * 100}%"></span>${previousComplete ? `<span class="marker" style="left:${((s.previous[key] || 0) / max) * 100}%"></span>` : ""}</div>`
            : spark(
                s.series.map((r) => r[key]),
                worse ? "var(--red)" : "#8c9bab",
              );
          return /* HTML */ `<tr
            class="${s.status === "investigate" ? "attention" : ""}"
          >
            <td>
              <div class="service-identity">
                <button class="service-name" data-inspect="${esc(s.name)}">
                  ${esc(s.name)}</button
                >${s.status === "investigate"
                  ? '<span class="signal-label">Investigate</span>'
                  : s.status === "partial"
                    ? '<span class="signal-label partial">Partial data</span>'
                    : ""}
              </div>
            </td>
            <td>
              <span class="cell-value numeric ${worse ? "bad" : ""}"
                >${format(s.current[key])}</span
              >${!complete ? '<span class="cell-sub">Partial</span>' : ""}
            </td>
            <td>
              <span class="comparison-value numeric ${worse ? "bad" : ""}"
                >${complete && previousComplete
                  ? change(diff, key === "errorRate" ? " pp" : "%")
                  : "—"}</span
              >
            </td>
            <td>${visual}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="4"><div class="empty">No services match “${esc(query)}”. Clear your search to see all services.</div></td></tr>`;
}
function chartTabs(metric, target) {
  return /* HTML */ `<div
    class="chart-tabs"
    role="group"
    aria-label="Chart metric"
  >
    ${[
      ["errorRate", "Error rate"],
      ["meanDailyP95", "Latency"],
      ["requests", "Traffic"],
      ["cost", "Spend"],
    ]
      .map(
        ([k, label]) =>
          `<button data-metric="${k}" data-target="${target}" aria-pressed="${metric === k}" class="${metric === k ? "active" : ""}">${label}</button>`,
      )
      .join("")}
  </div>`;
}
const metricCounts = {
  errorRate: "errorRows",
  requests: "requestRows",
  cost: "costRows",
  meanDailyP95: "latencyRows",
};
function hasMeasurements(summary, metric) {
  return summary.rows > 0 && summary[metricCounts[metric]] === summary.rows;
}
function hasComparison(service, metric) {
  return (
    service.comparisonComplete && hasMeasurements(service.previous, metric)
  );
}
function canCompareMetric(service, metric) {
  return (
    service.complete &&
    hasMeasurements(service.current, metric) &&
    hasComparison(service, metric)
  );
}
function renderOverview() {
  const compare =
    data.range.comparisonComplete &&
    data.services.every((s) => hasComparison(s, selectedMetric));
  $("#overview-chart-title").textContent = compare
    ? "Period comparison"
    : "Current period";
  $("#overview-chart").innerHTML = chart(
    data.series,
    data.previousSeries,
    selectedMetric,
    compare,
  );
}
function showDetail(name) {
  const s = data.services.find((r) => r.name === name);
  if (!s) return;
  $("#detail").dataset.service = name;
  const compareRequests = canCompareMetric(s, "requests"),
    compareErrors = canCompareMetric(s, "errorRate");
  $("#detail-content").innerHTML =
    `<div class="dialog-heading"><div><div class="eyebrow">SERVICE EXPLORER</div><h2>${esc(s.name)}</h2><p>${esc(s.regions.join(" · "))} · ${shortDate(data.range.start)} – ${shortDate(data.range.end)}</p></div><button class="icon-button close-dialog" aria-label="Close service explorer">✕</button></div><div class="detail-advice"><strong>${s.status === "investigate" ? "Next: locate the start of the deterioration." : s.status === "partial" ? "Next: review missing or conflicting telemetry." : "Next: compare the trend against this service’s objectives."}</strong>${s.status === "investigate" ? "Use the error and latency timelines to narrow the change window. Then check deployments, dependency health, and request logs for that window. This dataset shows symptoms, not root cause." : s.status === "partial" ? "Some measurements or baseline records are unavailable. Check data transparency before interpreting changes as an operational incident." : "No sharp error-rate increase was detected. Check latency and spend for changes; absence of a flag does not prove the service is healthy."}</div><div class="detail-metrics"><div class="detail-metric"><span>Requests</span><strong>${compact(s.current.requests)}</strong><small>${compareRequests ? change(delta(s.current.requests, s.previous.requests)) + " vs prior" : "Current period"}</small></div><div class="detail-metric"><span>Error rate</span><strong>${pct(s.current.errorRate)}</strong><small>${compareErrors ? change(s.delta, " pp") + " vs prior" : "Current period"}</small></div><div class="detail-metric"><span>Validated spend</span><strong>${money(s.current.cost)}</strong><small>${s.current.costRows} valid cost records / ${s.expected} expected</small></div></div><section class="chart-panel"><div class="section-heading"><div><h3>Follow the evidence</h3><p>${hasComparison(s, detailMetric) ? "Same-length periods, aligned by day." : "Current period."}</p></div>${chartTabs(detailMetric, "detail")}</div><div id="detail-chart">${chart(s.series, s.previousSeries, detailMetric, hasComparison(s, detailMetric))}</div></section><details class="daily-data"><summary>Daily source records (${s.records.length} of ${s.expected} expected)</summary><p class="chart-note" style="margin-bottom:10px">Accepted records after cleaning. Missing days and conflicts are explained in data transparency.</p><div class="table-scroll"><table class="records-table"><caption class="sr-only">Daily accepted records for ${esc(s.name)}</caption><thead><tr><th>Date</th><th>Region</th><th>Requests</th><th>Errors</th><th>Error rate</th><th>p95 (ms)</th><th>Cost (USD)</th></tr></thead><tbody>${s.records.map((r) => `<tr><td>${shortDate(r.date)}</td><td>${esc(r.region)}</td><td>${number(r.requests)}</td><td>${number(r.errors)}</td><td>${r.requests > 0 && r.errors !== null ? pct((r.errors / r.requests) * 100) : "—"}</td><td>${number(r.p95_ms)}</td><td>${r.cost_usd === null ? "Unverified" : number(r.cost_usd, 2)}</td></tr>`).join("")}</tbody></table></div></details><div style="margin-top:20px;display:flex;gap:18px;flex-wrap:wrap"><button class="button secondary" data-focus="${esc(s.name)}">Focus dashboard on this service</button><button class="text-button" data-export-service="${esc(s.name)}">Export service records</button></div>`;
  if (!$("#detail").open) $("#detail").showModal();
}
async function load(useInitial = false) {
  const id = ++requestId;
  $("#app").setAttribute("aria-busy", "true");
  let p = new URLSearchParams();
  if (useInitial) {
    p = new URLSearchParams(location.search);
  } else {
    if ($("#service").value) p.set("service", $("#service").value);
    if (data) {
      const end =
          selectedDays === "custom" ? $("#end").value : data.available.end,
        start =
          selectedDays === "custom"
            ? $("#start").value
            : [data.available.start, shift(end, -Number(selectedDays) + 1)]
                .sort()
                .at(-1);
      p.set("start", start);
      p.set("end", end);
    }
  }
  try {
    const response = await fetch("/api/dashboard?" + p);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Unable to load data");
    if (id !== requestId) return;
    data = payload;
    if (useInitial) {
      $("#service").innerHTML =
        '<option value="">All services</option>' +
        data.available.services
          .map((s) => `<option value="${esc(s)}">${esc(s)}</option>`)
          .join("");
      $("#service").value = initialService;
      if (p.has("start") || p.has("end")) {
        selectedDays =
          data.range.end === data.available.end &&
          [7, 14, 30].includes(data.range.days)
            ? data.range.days
            : "custom";
        $("#custom-dates").hidden = selectedDays !== "custom";
        $("#period").value = String(selectedDays);
      }
    }
    for (const key of ["start", "end"]) {
      $("#" + key).min = data.available.start;
      $("#" + key).max = data.available.end;
      $("#" + key).value = data.range[key];
    }
    history.replaceState(null, "", location.pathname + (p.size ? "?" + p : ""));
    render();
  } catch (error) {
    if (id !== requestId) return;
    $("#app").innerHTML =
      `<div class="error-state" role="alert"><h2>We couldn’t load this view.</h2><p>${esc(error.message)}</p><button class="button secondary" id="retry">Reset and try again</button></div>`;
    $("#export").disabled = true;
    $("#retry").onclick = () => {
      location.href = "/";
    };
  } finally {
    if (id === requestId) $("#app").removeAttribute("aria-busy");
  }
}
function exportRecords(service = "") {
  const rows = data.records.filter((r) => !service || r.service === service),
    keys = [
      "date",
      "service",
      "region",
      "requests",
      "errors",
      "p95_ms",
      "cost_usd",
    ];
  const cell = (v) => {
    let value = String(v ?? "");
    if (/^[=+@\-\t\r]/.test(value)) value = "'" + value;
    return '"' + value.replaceAll('"', '""') + '"';
  };
  const csv = [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => cell(r[k])).join(",")),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `service-pulse-${service || $("#service").value || "all"}-${data.range.start}-${data.range.end}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$("#service").addEventListener("change", () => load());
$("#period").addEventListener("change", (e) => {
  selectedDays =
    e.target.value === "custom" ? "custom" : Number(e.target.value);
  $("#custom-dates").hidden = selectedDays !== "custom";
  if (selectedDays !== "custom") load();
});
$("#apply-dates").addEventListener("click", () => load());
$("#export").addEventListener("click", () => exportRecords());
$("#methodology").addEventListener("click", () => $("#methods").showModal());
document.addEventListener("click", (e) => {
  const tableButton = e.target.closest("[data-table-metric]");
  if (tableButton) {
    tableMetric = tableButton.dataset.tableMetric;
    document.querySelectorAll("[data-table-metric]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tableMetric === tableMetric);
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.tableMetric === tableMetric),
      );
    });
    renderRows();
  }
  const inspect = e.target.closest("[data-inspect]");
  if (inspect) {
    detailMetric = "errorRate";
    showDetail(inspect.dataset.inspect);
  }
  if (e.target.closest(".close-dialog")) e.target.closest("dialog").close();
  if (e.target.closest("[data-methods]")) $("#methods").showModal();
  const focus = e.target.closest("[data-focus]");
  if (focus) {
    $("#detail").close();
    $("#service").value = focus.dataset.focus;
    load();
  }
  const exp = e.target.closest("[data-export-service]");
  if (exp) exportRecords(exp.dataset.exportService);
  const metric = e.target.closest("[data-metric]");
  if (metric) {
    const key = metric.dataset.metric;
    if (metric.dataset.target === "detail") {
      detailMetric = key;
      showDetail($("#detail").dataset.service);
    } else {
      selectedMetric = key;
      renderOverview();
      metric.parentElement
        .querySelectorAll("[data-metric]")
        .forEach((button) => {
          const active = button.dataset.metric === key;
          button.classList.toggle("active", active);
          button.setAttribute("aria-pressed", String(active));
        });
    }
  }
});
document.querySelectorAll("dialog").forEach((d) =>
  d.addEventListener("click", (e) => {
    if (e.target === d) {
      const r = d.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        d.close();
    }
  }),
);
load(true);
