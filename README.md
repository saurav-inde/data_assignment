# Service Pulse

A morning operations dashboard: see the most important deterioration, compare it with the prior period, and open the underlying evidence. Built for the SafeAI full-stack take-home using Codex.

Live: https://service-pulse-kappa.vercel.app · Source: https://github.com/saurav-inde/data_assignment

## Run

Requires Node.js 22 or newer. From this directory:

```sh
npm start
```

Open http://localhost:3000. No dependency installation, database, API key, or account is needed. `PORT` can override 3000. The local server binds to loopback. For a container host, set `HOST=0.0.0.0` and the platform-provided `PORT`. Google Fonts are optional; readable system fonts are the fallback.

```sh
npm test
```

## The first decision

The default view uses the last seven days **in the dataset**, October 24–30, 2026, compared with October 17–23. Search's error rate increased from approximately 0.84% to 2.69%, with slightly lower traffic. Its mean daily p95 also rose. The dashboard proposes an investigation and provides the timeline and daily records. It does not claim an incident's cause or pretend historical data is live.

The first screen presents one investigation, then three quiet totals for volume, reliability, and validated spend. The service list shows one measure at a time through Reliability, Latency, Traffic, and Spend tabs. Shared-scale traffic/spend bars compare services; a marker shows the prior period. Error-rate and latency sparklines show each service's direction (individually scaled, not suitable for comparing absolute levels). Additional period charts are collapsed until requested. The service explorer contains aligned current/prior charts and exact accepted records. Service and date filters affect every metric; the service-name search and sort affect the landscape table only. CSV export contains accepted records for the selected period, with unavailable values left blank.

## Architecture

- `service-usage.json`: unchanged supplied fixture.
- `lib/data.mjs`: pure normalization, period selection, coverage, aggregation, and triage rules.
- `lib/handler.mjs`: Fetch-based HTTP API shared by local Node and the Worker build.
- `server.mjs`: small Node HTTP adapter and asset loader.
- `public/`: accessible HTML, responsive CSS, and native JavaScript/SVG UI.
- `test/`: data/API tests and isolated presentation regression tests using the built-in Node runner.
- `scripts/build.mjs`: produces a self-contained Cloudflare Worker; local startup does not require this build.
- `api/dashboard.mjs` and `vercel.json`: Vercel deployment. The function reuses `lib/handler.mjs`; `public/` is served as static files.

The code keeps three responsibilities separate: data rules, HTTP delivery, and UI presentation. Small functions and a handler that accepts its data/assets are sufficient here; there are no class hierarchies, dependency-injection containers, or speculative service layers.

The no-dependency implementation keeps the one-command run reproducible and the submission easy to inspect. A framework and database would add setup without improving this small read-only workflow. Rendering and calculation logic are separate, so the UI can be replaced without duplicating business rules.

## Deployment

The app is deployed on Vercel from `main`. Vercel runs `npm test` as the build step, serves `public/`, and runs `/api/dashboard` as a serverless function using the same handler and data rules as `npm start`.

## API

`GET /api/dashboard?service=search&start=2026-10-24&end=2026-10-30`

All parameters are optional. Dates are inclusive ISO dates within the dataset. Defaults: all services, last seven days. Invalid dates, reversed/out-of-bounds ranges, and unknown services return HTTP 400 with an error message. The response includes selected/prior aggregates, service summaries, daily series, accepted records, quality notes, and available filters. An optional `q` service-name filter is also supported by the API. Other methods return 405; unknown routes return 404.

## Data decisions

1. An exact payments duplicate on October 12 is removed. Field order does not affect duplicate detection.
2. Two null latency measurements remain unavailable; the other valid metrics in those records remain usable.
3. Search's negative cost on October 9 is unverified. It could be a credit. It is excluded from validated spend, never made positive or silently zeroed. The view labels incomplete spend.
4. Service names are normalized. `Payments-API` on October 19 collides with a different `payments-api` record. Both conflicting records are excluded. The similarly unusual traffic and absent web-gateway record suggest an identity problem, but do not establish a correction.
5. Coverage expects one record per observed service/region/day. Missing records do not mean zero usage. The source has 241 rows, 238 accepted rows after duplicate and conflict handling, and eight canonical services.
6. Error rate is sum(errors)/sum(requests), using valid pairs. Missing and zero denominators yield unavailable, never infinity or invented zero. Requests and errors are nonnegative integer counts.
7. Latency summaries are **means of available daily p95 measurements**, not pooled p95. Raw measurements remain inspectable.
8. Period comparison uses the preceding equal-length window. Incomplete record baselines suppress investigation signals and headline changes. Charts show only the current period when the baseline or its selected metric is incomplete.
9. An investigation flag requires an error-rate increase of at least 0.30 percentage points and at least 50% relative to the previous period, with complete record coverage. This is an explained triage heuristic, not a claimed SLO. “No flag” does not mean healthy.

## Extending it

New service names and regions are discovered from the data; there is no fixed list or per-service UI code. Append records with the same schema, or replace the file loader with a data adapter. Dates, filter options, coverage, charts, and summaries follow the data. For larger datasets, aggregate server-side at ingestion and paginate daily records.

## What I would change next

Add a source-data contract with service lifecycle metadata and a correction process. That would resolve conflicting identities and negative costs, and distinguish a legitimately new service from missing telemetry. Next, use service-specific SLOs rather than one heuristic. Request-level latency histograms would be required for true cross-period p95.

## Scope and verification

The tool is read-only: it recommends investigation and exports evidence; it does not change infrastructure, create tickets, or invent deployment history. It is a historical snapshot, not a monitoring/alerting service. No authentication or persistence is needed for the local fixture. Keyboard-accessible native controls, modal Escape handling, readable labels, text alongside color, responsive layouts, and reduced-motion support are included.

The test suite verifies duplicate handling, weighted rates, missing metrics, conflicts, actual fixture results, partial periods, scoped filters, dynamically discovered services/regions, and HTTP errors. Run it with `npm test`. See `VERIFICATION.md` for the checks performed on the delivered version.

Codex assisted with implementation and verification. Design choices and limitations are recorded here so the applicant can walk through the code and challenge its assumptions.

The period selector is a dropdown with 7/14/30-day and custom options. Without an investigation flag, the overview starts with metrics and a small status line. “Working normal” indicates no error-rate deterioration flag with a complete comparison; incomplete comparisons instead read “Current period only.”
