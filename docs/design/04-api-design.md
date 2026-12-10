# ABS Statistics Explorer — API Design

| | |
|---|---|
| **Document** | API design |
| **Parent** | [Master design document](./00-design-doc.md) |
| **Status** | Draft |
| **Revision** | 1.0 |
| **Audience** | Engineering, mobile/web, QA |

## 1. API goals

- Expose catalogue, series metadata, and observations with typed contracts.
- Keep large data bounded and paginated; never return an unbounded table.
- Let clients render charts and share exact view state.
- Provide clear errors and freshness/source metadata.
- Keep ingestion failures and upstream ABS limitations from becoming unclear client errors.

Use a typed API (tRPC over HTTP is the recommended starting point) with Zod validation. If external/third-party clients require REST/GraphQL later, expose a stable versioned facade; the internal domain remains the same.

## 2. Shape and conventions

- JSON request/response; UTF-8; ISO 8601 dates/periods.
- Periods: include `periodStart`, `periodEnd`, and `periodType` (e.g., monthly, quarterly, annual) rather than a single ambiguous date.
- IDs: opaque/stable IDs for catalogue/series; do not rely on internal surrogate IDs in public contracts if they can change. Use a public `id` plus internal keys as needed.
- Pagination: cursor-based (`cursor`, `limit`), with `nextCursor` and `hasMore`. Ordering must be stable and documented.
- Errors: typed code, user-safe message, optional details/request ID. Do not expose stack traces or SQL.
- Dates/times: date-only for statistical periods; do not introduce time zones unless the source does. Use UTC only for server timestamps.
- All procedures validate inputs and output bounds; unknown series/ranges return typed errors or explicit empty results per procedure.

### Public vs internal

- Public: search, catalogue, series, observations, health/source status (non-sensitive).
- Internal/admin: ingestion status/controls, raw metrics, maintenance actions. Do not expose these to unauthenticated clients.

MVP is public/read-only. If accounts are added, add auth context and authorize access; do not change public read contracts unnecessarily.

## 3. Procedures (initial)

| Procedure | Purpose | Key inputs | Key outputs |
|---|---|---|---|
| `catalog.search` | Search statistics | `query`, `filters`, `sort`, `cursor`, `limit` | Results, facets/summary, pagination |
| `catalog.getFacets` | Filter options/counts | `query`/filters context | Facet values/counts |
| `catalog.getDataflow` | Dataset metadata | `dataflowId` | Metadata, coverage, source link |
| `series.get` | Series metadata | `seriesId` | Metadata, coverage, flags/notes |
| `observations.get` | Observations for one series/range | `seriesId`, `start`, `end`, `limit` | Observations, coverage, truncation info |
| `observations.getBatch` | Observations for chart rendering | `seriesIds`, `start`, `end`, options | Per-series observations/coverage |
| `chart.share` (optional) | Create/share reference | Encoded view state | Share ID/URL or canonical state |
| `health` | Liveness/readiness | — | Status/version |
| `meta.sourceStatus` (internal/public-safe) | Freshness/ingestion status | — | Last refresh, status, known issues (non-sensitive) |

Batch limits: cap `seriesIds` (start with a small product limit, e.g. 8–12; tune after measurement) and observation points/range. Return a typed error when a request exceeds limits; suggest narrowing.

### Example contracts (illustrative)

```ts
// Search result item
type SeriesSummary = {
  id: string;
  title: string;
  summary?: string;
  dataflowId: string;
  frequency?: string;
  unit?: string;
  earliestPeriod?: string;
  latestPeriod?: string;
  latestValue?: number | null;
  coverageComplete: boolean; // false if truncated/not fully ingested
};

// Observation
type Observation = {
  periodStart: string; // YYYY-MM-DD
  periodEnd?: string;
  periodType: 'monthly' | 'quarterly' | 'annual' | (string & {});
  value: number | null;
  flags: string[]; // source/status codes
};

// Chart request
type ChartRequest = {
  seriesIds: string[];
  start?: string;
  end?: string;
  chartType?: 'line' | 'area' | 'bar';
  indexBasePeriod?: string | null; // chosen statistical period for index-to-100
};
```

Implementations must not assume every field is present; return explicit nulls/flags and coverage metadata.

## 4. Behavior details

### Search

- Match title, summary/notes, keywords, and dimension/codelist labels; support phrase and synonyms.
- Filters are combinable and explainable; return active filters and clear counts.
- Stable sort: relevance default; allow latest/ A–Z. Ties broken by a stable ID.
- Pagination with a cursor; do not use offset-only for large catalogs if it degrades.
- Zero results: empty result set with suggestions (client-side) and metadata for analytics.

### Series/observations

- `series.get` returns metadata needed for display: title, reference, dimensions, unit, multiplier, frequency, earliest/latest, last updated, source/notes, and quality flags.
- `observations.get`/`getBatch` return observations in deterministic order (period ascending) and include:
  - series coverage (earliest/latest in the response/source),
  - whether the result was truncated/limited,
  - series metadata/unit so the client can label axes.
- If a range has no observations, return an empty list with coverage metadata, not a generic 404 (unless the series itself is unknown).
- If a series is unknown/not ingested, return `NOT_FOUND` with a user-safe message; the client can suggest search.
- Do not silently interpolate. Gaps are represented by missing periods/flags; the client renders gaps.
- Respect maximum points/range; if exceeded, return a typed `RANGE_TOO_LARGE`/truncated flag with guidance. Do not silently downsample data exported to CSV.

### Caching/freshness

- Cache catalogue/metadata and observations appropriately. Use data version/ETag or `Cache-Control` based on freshness; avoid caching stale data indefinitely.
- Chart responses should include a `sourceUpdatedAt`/`dataAsOf` where known.
- Do not call ABS synchronously for normal chart renders. If a refresh is needed, do it in the background and return current data with a freshness indicator.

### Sharing

- Prefer URL state for the MVP: encode `seriesIds`, range, chart type, index base, and display options in a compact, validated query string/hash.
- On open, decode/validate; if invalid/unknown, fall back to a safe default (e.g., first series, full available range) and explain.
- If server-side share links are required, store an opaque share ID with the view state and expiry/access rules; do not expose raw internal data. Define ownership/privacy (MVP: unlisted/public link; no personal data).
- Share links should not depend on a user being logged in for the MVP.

### Errors

Examples:

- `INVALID_QUERY` — malformed dates/filters/limits.
- `NOT_FOUND` — unknown series/dataflow.
- `TOO_MANY_SERIES` / `RANGE_TOO_LARGE` — exceeds product/performance limits.
- `DATA_UNAVAILABLE` — no ingested data/ingestion failure; include freshness if known.
- `RATE_LIMITED` — with retry guidance.
- `INTERNAL` — generic; log details server-side.

Map errors to UI: retry, narrow range, choose another series, or show stale data. Never show raw internal errors.

## 5. Rate limiting and abuse

- Rate-limit by IP/anonymous context and, if available, account. Use sensible per-route limits; prioritize search/batch/chart endpoints.
- Add quotas/observability; return `RATE_LIMITED` with retry guidance.
- Protect against expensive large requests; cap series/points/range and use pagination.
- Do not expose upstream ABS rate-limit details in a way that encourages abuse; log and handle internally.

## 6. API testing

- Contract/schema tests; validation tests (bad dates, limits, unknown IDs).
- Pagination/ordering tests; duplicate/overlap tests.
- Batch limits and truncation behavior.
- Error mapping; no internal leakage.
- Integration tests with seeded data; test missing data/gaps/flags.
- Performance tests for search/chart payloads; verify indexes/query plans.
- Client compatibility: tRPC types/end-to-end; mobile/web share URL round-trip.

## 7. Open API questions

1. Is server-side sharing required, or is URL state sufficient at launch?
2. What are the maximum series/points/range limits for mobile vs web?
3. How should revisions/versioned data be exposed (latest only vs versions)?
4. Are facets/counts required in the first release, or can they be derived client-side from a smaller catalogue?
5. What freshness/status information is appropriate to expose publicly?

## Implementation status — first working increment (2026-12-10)

**Status:** provisional local prototype, not a production or release-approved implementation. **Owner/reviewers:** engineering implementation; product, data, accessibility, security and legal reviewers to be assigned. **Audience:** the discipline(s) named above and contributors evaluating the demo.

The current implementation deliberately narrows the preceding target design: one CPI 2.0.0 quarterly all-groups Australia series, a manually refreshed validated local snapshot and one shared Expo web/native UI. This is not a full metadata-driven catalogue, hosted API, database, scheduler, or evidence of complete ABS historical coverage. The original sections describe the intended architecture and later requirements, not features already delivered. See [the decision log](./open-questions.md) and repository README for the actual implementation, operating commands, tests, limits, and release blockers.

**Alternatives and trade-off:** a database/API/automated worker remains the production direction; the snapshot makes the bounded demo runnable without a paid service, but requires manual refresh, has no server-side query/monitoring or revision history, and can become stale. Direct client calls to ABS were rejected due to availability and platform/network variability. This prototype stores no personal data; no secrets are needed. Treat source strings as untrusted, retain status/notes, do not claim official endorsement, and review API licence/attribution before redistribution.

**Data flow and reliability:** a separate ingestion command requests the pinned official ABS CSV selection, validates rows and coverage, records provenance and replaces the last-good snapshot only after success. A failed refresh leaves it unchanged. Period gaps and null/flagged observations must not be interpolated. Availability before the returned first observation remains unknown. **Rollout/tests:** unit tests for parsing, periods and gaps, web build and real-platform smoke tests are required; report actual results, untested accessibility, native platform and operational work honestly. **Risks/open decisions:** metadata changes, stale snapshots, data quality, chart accessibility, legal review, deployment and automation remain open; consult the decision log before expanding coverage.
