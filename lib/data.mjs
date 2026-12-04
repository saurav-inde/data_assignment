export const DAY = 86400000;
export const shift = (date, days) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
export const validDate = (value) =>
  typeof value === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;
const numeric = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
export function normalize(input) {
  const issues = [],
    seen = new Set(),
    groups = new Map(),
    services = new Set();
  input.forEach((original, index) => {
    const row = { ...original },
      fingerprint = JSON.stringify(
        Object.keys(row)
          .sort()
          .map((k) => [k, row[k]]),
      );
    const issue = (type, message) =>
      issues.push({
        type,
        date: row.date,
        service:
          typeof row.service === "string"
            ? row.service.trim().toLowerCase()
            : "unknown",
        message,
        sourceRow: index + 1,
      });
    if (seen.has(fingerprint)) {
      issue("duplicate", "Identical source row removed; totals count it once.");
      return;
    }
    seen.add(fingerprint);
    if (
      !validDate(row.date) ||
      typeof row.service !== "string" ||
      !row.service.trim() ||
      typeof row.region !== "string" ||
      !row.region.trim()
    ) {
      issue("invalid", "Invalid record identity; excluded.");
      return;
    }
    row.service = row.service.trim().toLowerCase();
    row.region = row.region.trim().toLowerCase();
    services.add(row.service);
    if (row.service !== original.service)
      issue(
        "name",
        `Normalized “${original.service}” to “${row.service}”; original retained in source.`,
      );
    for (const key of ["requests", "errors", "p95_ms", "cost_usd"]) {
      if (
        !numeric(row[key]) ||
        (["requests", "errors"].includes(key) && !Number.isInteger(row[key]))
      ) {
        issue(
          key,
          `${key}: ${String(row[key])} is unavailable or unverified; excluded only from affected metrics.`,
        );
        row[key] = null;
      }
    }
    if (
      row.errors !== null &&
      row.requests !== null &&
      row.errors > row.requests
    ) {
      issue("errors", "Errors exceed requests; error-rate pair excluded.");
      row.errors = null;
    }
    const key = [row.date, row.service, row.region].join("|");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  });
  const rows = [];
  for (const group of groups.values()) {
    if (group.length > 1) {
      issues.push({
        type: "conflict",
        date: group[0].date,
        service: group[0].service,
        message: `${group.length} conflicting records for this date, service and region. Both excluded; no guessed reassignment.`,
      });
    } else rows.push(group[0]);
  }
  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
  );
  const dates = input
    .map((r) => r.date)
    .filter(validDate)
    .sort();
  return {
    rows,
    issues,
    services: [...services].sort(),
    minDate: dates[0],
    maxDate: dates.at(-1),
    sourceCount: input.length,
  };
}
export function summarize(rows) {
  const requestsRows = rows.filter((r) => r.requests !== null),
    paired = rows.filter((r) => r.requests !== null && r.errors !== null),
    costs = rows.filter((r) => r.cost_usd !== null),
    latency = rows.filter((r) => r.p95_ms !== null);
  const sum = (a, k) => a.reduce((n, r) => n + r[k], 0),
    denominator = sum(paired, "requests");
  return {
    requests: requestsRows.length ? sum(requestsRows, "requests") : null,
    errors: paired.length ? sum(paired, "errors") : null,
    errorRate:
      denominator > 0 ? (sum(paired, "errors") / denominator) * 100 : null,
    cost: costs.length ? sum(costs, "cost_usd") : null,
    meanDailyP95: latency.length
      ? sum(latency, "p95_ms") / latency.length
      : null,
    rows: rows.length,
    requestRows: requestsRows.length,
    errorRows: paired.length,
    costRows: costs.length,
    latencyRows: latency.length,
  };
}
export function dashboard(model, params = new URLSearchParams()) {
  const end = params.get("end") || model.maxDate;
  if (!validDate(end)) throw new Error("Choose a valid end date.");
  const start =
      params.get("start") || [model.minDate, shift(end, -6)].sort().at(-1),
    service = params.get("service") || "",
    query = (params.get("q") || "").trim().toLowerCase();
  if (
    !validDate(start) ||
    !validDate(end) ||
    start > end ||
    start < model.minDate ||
    end > model.maxDate
  )
    throw new Error("Choose a valid date range within the available dataset.");
  if (service && !model.services.includes(service))
    throw new Error("Unknown service.");
  const days = Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1,
    previousEnd = shift(start, -1),
    previousStart = shift(start, -days);
  const names = model.services.filter(
    (s) => (!service || s === service) && s.includes(query),
  );
  const selected = model.rows.filter((r) => names.includes(r.service)),
    inRange = (r, a, b) => r.date >= a && r.date <= b;
  const current = selected.filter((r) => inRange(r, start, end)),
    previous = selected.filter((r) => inRange(r, previousStart, previousEnd));
  const series = (source, a) =>
    Array.from({ length: days }, (_, i) => {
      const date = shift(a, i);
      return { date, ...summarize(source.filter((r) => r.date === date)) };
    });
  const services = names
    .map((name) => {
      const all = model.rows.filter((r) => r.service === name),
        now = current.filter((r) => r.service === name),
        before = previous.filter((r) => r.service === name),
        metrics = summarize(now),
        baseline = summarize(before);
      const regions = [...new Set(all.map((r) => r.region))],
        expected = days * regions.length;
      const complete = now.length === expected,
        comparisonComplete =
          before.length === expected && previousStart >= model.minDate;
      const delta =
        metrics.errorRate !== null && baseline.errorRate !== null
          ? metrics.errorRate - baseline.errorRate
          : null;
      const worse =
        complete &&
        comparisonComplete &&
        metrics.errorRows === expected &&
        baseline.errorRows === expected &&
        delta !== null &&
        delta >= 0.3 &&
        metrics.errorRate >= baseline.errorRate * 1.5;
      return {
        name,
        regions,
        current: metrics,
        previous: baseline,
        complete,
        comparisonComplete,
        expected,
        status: worse
          ? "investigate"
          : !complete ||
              !comparisonComplete ||
              now.some(
                (r) =>
                  r.cost_usd === null ||
                  r.p95_ms === null ||
                  r.errors === null ||
                  r.requests === null,
              )
            ? "partial"
            : "steady",
        delta,
        series: series(now, start),
        previousSeries: series(before, previousStart),
        records: now,
      };
    })
    .sort(
      (a, b) =>
        (a.status === "investigate" ? -1 : 0) -
          (b.status === "investigate" ? -1 : 0) ||
        (b.delta ?? -Infinity) - (a.delta ?? -Infinity) ||
        a.name.localeCompare(b.name),
    );
  const issues = model.issues.filter(
    (r) => names.includes(r.service) && inRange(r, previousStart, end),
  );
  return {
    range: {
      start,
      end,
      days,
      previousStart,
      previousEnd,
      comparisonComplete: previousStart >= model.minDate,
    },
    available: {
      start: model.minDate,
      end: model.maxDate,
      services: model.services,
    },
    current: summarize(current),
    previous: summarize(previous),
    services,
    issues,
    series: series(current, start),
    previousSeries: series(previous, previousStart),
    records: current,
    sourceCount: model.sourceCount,
  };
}
