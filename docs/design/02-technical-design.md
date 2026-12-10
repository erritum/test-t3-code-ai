# ABS Statistics Explorer — Technical Design

| | |
|---|---|
| **Document** | Technical design |
| **Parent** | [Master design document](./00-design-doc.md) |
| **Status** | Draft |
| **Revision** | 1.0 |
| **Audience** | Engineering, DevOps, data, QA |

## 1. Technical summary

A TypeScript monorepo with Expo clients (iOS, Android, web) and a typed server/API backed by PostgreSQL. A separate ingestion worker reads the official ABS Data API, normalizes SDMX/CSV data into a canonical long-form model, and writes it with provenance and idempotency. Clients consume a typed API (tRPC) and render charts through a renderer abstraction with accessible data-table fallbacks.

The design favors one coherent product and a small number of well-tested services over many small services.

## 2. Principles

- **Type safety end to end:** shared API types/schemas; Zod validation at boundaries; strict TypeScript.
- **Server owns truth:** catalogue, data, freshness, and permissions live server-side; clients are clients.
- **Separation of concerns:** ingestion, API, and presentation are distinct; UI changes do not require re-fetching from ABS.
- **Testable core:** date/period, series-key, indexing, and normalization logic are pure modules with unit tests.
- **Least complexity:** no microservices unless a clear scaling/ownership boundary justifies them.
- **Platform adaptation:** shared design tokens/domain logic; native conventions where they matter.

## 3. Repository structure (suggested)

```
apps/
  mobile/                 # Expo Router app (iOS/Android/web)
  api/                    # HTTP API + tRPC (Hono or equivalent)
packages/
  ui/                     # design tokens, primitives, platform adapters
  core/                   # domain logic: periods, series keys, indexing, formatting
  db/                     # Prisma schema/migrations/client
  catalog/                # catalogue/facet/search helpers
  config/                 # ESLint/Prettier/TsConfig/shared tooling
tools/
  ingest/                 # ingestion worker/CLI
  fixtures/               # ABS/SDMX/CSV fixtures and synthetic data
docs/
  design/                 # design documents
```

Use Turborepo for task orchestration (`build`, `dev`, `lint`, `typecheck`, `test`, `e2e`). Use pnpm workspaces. Keep the mobile app and API independently buildable where practical, with shared packages consumed by both.

## 4. Clients

### 4.1 Cross-platform app

- **Expo** with **expo-router**; React Native for iOS/Android and react-native-web for web.
- One product/information architecture; platform-adaptive navigation and primitives.
- Target current stable Expo SDK at build time; document the pinned SDK and required native versions. Do not assume a specific SDK version without checking.
- Safe area, responsive layout, large text/text scaling, and touch targets are baseline requirements.
- Web: responsive layout, keyboard access, semantic markup where RN Web maps it; add SEO/SSR only if public discovery is a hard requirement (see §12).
- Native: offline cache for last-viewed series/chart; stale indicators; background/refresh behavior that respects battery/user expectations.

### 4.2 Shared client packages

- `packages/core`: date/period utilities (period start/end, frequency, ranges), series key hashing/filtering, index-to-100 calculations, formatting, chart-spec construction, and test helpers. Pure and framework-agnostic where possible.
- `packages/ui`: design tokens, accessible primitives, and platform adapters. Avoid forcing a single web/native rendering model where native conventions differ.
- API client generated/validated from tRPC routers; TanStack Query for server state, retries, caching, and invalidation.

### 4.3 Navigation and layout

- Mobile: bottom tabs (Discover, Saved, Settings) or equivalent; push detail/chart screens; sheets for filters/series selection.
- Web: sidebar/nav plus content; responsive collapse to mobile pattern; keyboard shortcuts optional and discoverable.
- Chart view is a first-class screen, not a modal only, so it can be shared/deep-linked.

## 5. API and application server

- **Hono** (or equivalent small TypeScript HTTP framework) hosting **tRPC** procedures. Choose based on team familiarity and deployment target; the important properties are typed procedures, validation, and a deployable server.
- **Zod** schemas for input/output validation; infer types from schemas.
- Procedures are read-only for the MVP. Use transactions only where writes/atomicity are required.
- Pagination: cursor-based for observations/search; bounded batch sizes for multi-series chart requests.
- Caching: server-side cached catalogue/observations; HTTP cache headers for immutable/hashable responses; respect upstream limits.
- Errors: typed error codes; no raw stack traces/internal details; user-safe messages.
- Rate limiting per IP/token where appropriate; protect expensive search/chart endpoints.
- Health/readiness endpoints; ingestion status endpoint for internal ops (not public data leaks).
- API contract documented in [`04-api-design.md`](./04-api-design.md).

### Deployment shape

- API as a container/long-running process or managed Node host; WebSocket/SSE only if needed for progress/updates (not required for MVP).
- PostgreSQL managed instance with automated backups; migrations run as a controlled step.
- Static/CDN assets for web where appropriate; mobile builds via a build service (e.g. EAS Build) and distribution through TestFlight/Play internal/closed testing.
- Choose hosting based on cost, latency, privacy, operational capacity, and release process. Document the choice and alternatives. Do not claim compliance/residency without evidence.

## 6. Database and search

### 6.1 Core model

See [`03-data-design.md`](./03-data-design.md) for the canonical model and ingestion semantics. Minimum tables/concepts:

- `dataflow` (ABS reference/version, title, description, frequency, topics, source URL, status).
- `dimension` and codelist metadata.
- `series` (deterministic key, labels, unit, multiplier, earliest/latest period, counts).
- `observation` (series key, period, value, flags/status, source revision, ingested_at).
- `ingest_run` (request, counts, status, error, checksum).
- Search fields/index: title, description/notes, keywords, dimension labels, facets.

Use constraints: unique series key, unique observation key, foreign keys, check constraints for non-negative counts/periods where applicable. Use partial indexes/covering indexes for common queries (series by dataflow, observations by series/period, search facets).

### 6.2 Search

- Start with PostgreSQL full-text search (`tsvector`) and trigram indexes for fuzzy/short queries. Index titles, descriptions, notes, and dimension/codelist labels.
- Facets computed from catalogue metadata; keep facet counts consistent with the result set or clearly label approximate counts.
- Relevance: title/keyword boosts, phrase handling, synonyms/abbreviations (e.g., CPI/consumer price index), and curated collections.
- If search quality/latency proves insufficient, add a dedicated search engine; do not start with one by default.
- Zero-result behavior: suggest refinements, show collections, and collect feedback.

### 6.3 Data integrity

- Deterministic series key from dataflow + dimension members (normalize codes/order; preserve labels separately).
- Upsert observations on `(series_id, period_start, period_type)` or an equivalent deterministic key.
- Validate periods, values, units, and flags; quarantine invalid records rather than silently dropping them.
- Track source revision/ingest run so users/operators can understand freshness.

## 7. Ingestion

See [`03-data-design.md`](./03-data-design.md) for the detailed pipeline.

High-level:

1. **Catalogue discovery:** list dataflows/structures; store metadata and source references. Curate/limit the initial catalogue.
2. **Metadata fetch:** dataflow, data structure, codelists; normalize labels/codes.
3. **Data fetch:** request observations in bounded chunks (time ranges/dimensions), using compression and appropriate format. Respect the API's 30-second/10 MB/URL-length constraints; use CSV/full extracts where suitable.
4. **Normalize:** map to canonical observations; preserve codes/labels, flags, units, frequency, and period metadata.
5. **Validate:** counts, duplicates, key integrity, date ranges, value sanity; compare against source row counts where possible.
6. **Write:** transactional per dataflow/run where practical; upsert; update series coverage; record ingest_run.
7. **Publish/refresh:** mark catalogue fresh; update search index; alert on failure/coverage drops.
8. **Schedule:** periodic refresh and manual refresh; overlap lock/queue; never run concurrent writes to the same series without coordination.

Do not call the ABS API synchronously from chart requests. Serve cached/ingested data; if a fresh value is essential, use a bounded background refresh and show staleness.

## 8. Charts and presentation

- Define a platform-neutral **chart spec**: series IDs/values, x periods, y values/units, chart type, range, options (index base, stacking, axis mode), accessibility summary, and source metadata.
- Renderer abstraction:
  - Web: a proven SVG/Canvas library (e.g. Recharts/Visx) or a custom renderer; test responsive behavior, keyboard, and screen-reader alternatives.
  - Native: a React Native chart library (e.g. Victory Native or another verified option); test gestures, performance, and text scaling.
- Verify the chosen library on the actual target stacks before committing. If a single library cannot meet both, keep the spec shared and adapters separate.
- Always provide a data table and a text summary; charts are not the only way to consume data.
- Handle large series/pagination: downsample for display only when mathematically honest (e.g. aggregate/representative points) and label it; never silently drop observations from the exported data.
- Accessibility: contrast, non-color encoding, focusable controls, screen-reader summaries, reduced motion, text scaling.
- Chart performance: avoid re-rendering entire charts on every tiny state change; memoize; virtualize large tables; measure.

## 9. State, caching, and sharing

- Server state: TanStack Query with sensible stale times; invalidate/refresh on explicit actions; show stale/fresh states.
- UI state: local/component state or a small store for draft filters/chart options; URL query params for shareable chart state.
- Share: encode series IDs, range, chart type, index base, and display options in the URL (or a server-side share record if required). Validate on open; fall back to a safe default with a clear message.
- Saved charts: device-local storage for MVP (with a schema version); migration/backup/export path; optional account-backed later.
- Offline: cache last successful chart/data with timestamps; show “offline/stale”; retry when online. Do not present cached data as live.

## 10. Testing and quality

See [`05-testing-ops.md`](./05-testing-ops.md) for the full matrix.

- Unit: pure domain logic (periods, keys, indexing, formatting, normalization) with edge cases.
- Integration: API procedures against a test database; validation, pagination, errors.
- Data: ingestion fixtures; reconciliation; duplicate/idempotency; gap/flag preservation; “earliest period” behavior.
- Component/E2E: web critical flows; mobile smoke/flows; accessibility automated/manual.
- Contract: tRPC schema/client compatibility; API error contracts.
- Non-functional: performance budgets, load/soak, security/secret/dependency scans.

## 11. Observability, operations, and security

- Structured logs with request/correlation IDs; redact personal/sensitive data.
- Metrics: API latency/errors, chart payload size, search zero-rate, ingestion success/freshness, data coverage, mobile crash/performance.
- Error tracking with source maps for web/native where appropriate; alert on ingestion failure and freshness thresholds.
- Health/readiness; migration/backup/restore runbooks; rollback/feature flags.
- Security: TLS, least-privilege DB roles, server-side secrets, input validation, rate limits, dependency scanning, secure headers, CSRF/XSS considerations for web, and safe file exports.
- Privacy: no personal data in MVP; minimize any analytics; publish policy; comply with ABS terms/attribution.

## 12. Alternatives and trade-offs

| Decision | Options | Trade-off |
|---|---|---|
| Client strategy | Expo all platforms vs Next.js web + separate native apps | Expo gives one product/adaptive web; Next.js may be better for SEO/desktop but doubles UI work. Choose based on public-discovery requirements. |
| API | tRPC vs REST/GraphQL | tRPC fits TypeScript end-to-end; REST/GraphQL may be better for diverse/external clients. Start with tRPC internally. |
| DB/ORM | PostgreSQL + Prisma vs Drizzle/other | Prisma is mature/type-friendly; verify migration/runtime fit for the deployment. ORM choice is replaceable if needed. |
| Search | Postgres FTS/trigram vs dedicated engine | Postgres keeps ops simple; a dedicated engine may improve relevance/latency at added cost. |
| Ingestion | Separate worker vs API background jobs | Separate worker isolates failures/scale; a single process may be enough for a small catalogue. |
| Charts | One library vs per-platform renderers | Shared spec + adapters balances consistency and native performance; verify library support. |

## 13. Risks

- ABS API changes/access/limits: monitor, version adapters, document fallback.
- Catalogue scope/quality: prioritize, curate, publish coverage, expand incrementally.
- Cross-platform chart/accessibility gaps: prototype early; require verification before scaling.
- Data gaps/revisions: communicate; avoid interpolation unless labelled.
- Cost/latency from large extracts or per-request calls: ingest/cache; chunk; monitor.
- Scope creep (“any statistic”): use a coverage roadmap and release gates.

## 14. First implementation milestones

1. Scaffold monorepo/CI/typecheck/lint/test; design tokens; app shells for web/iOS/Android.
2. Ingest one bounded collection into a local/dev database; build search + series detail + single-series chart.
3. Verify data/source on web and one native platform; add data-quality/empty/error states.
4. Add multi-series/index/compare, CSV, share URL, accessibility pass; port to remaining platform.
5. Expand catalogue; add observability/ops; harden/performance/security; beta/launch.

## Implementation status — first working increment (2026-12-10)

**Status:** provisional local prototype, not a production or release-approved implementation. **Owner/reviewers:** engineering implementation; product, data, accessibility, security and legal reviewers to be assigned. **Audience:** the discipline(s) named above and contributors evaluating the demo.

The current implementation deliberately narrows the preceding target design: one CPI 2.0.0 quarterly all-groups Australia series, a manually refreshed validated local snapshot and one shared Expo web/native UI. This is not a full metadata-driven catalogue, hosted API, database, scheduler, or evidence of complete ABS historical coverage. The original sections describe the intended architecture and later requirements, not features already delivered. See [the decision log](./open-questions.md) and repository README for the actual implementation, operating commands, tests, limits, and release blockers.

**Alternatives and trade-off:** a database/API/automated worker remains the production direction; the snapshot makes the bounded demo runnable without a paid service, but requires manual refresh, has no server-side query/monitoring or revision history, and can become stale. Direct client calls to ABS were rejected due to availability and platform/network variability. This prototype stores no personal data; no secrets are needed. Treat source strings as untrusted, retain status/notes, do not claim official endorsement, and review API licence/attribution before redistribution.

**Data flow and reliability:** a separate ingestion command requests the pinned official ABS CSV selection, validates rows and coverage, records provenance and replaces the last-good snapshot only after success. A failed refresh leaves it unchanged. Period gaps and null/flagged observations must not be interpolated. Availability before the returned first observation remains unknown. **Rollout/tests:** unit tests for parsing, periods and gaps, web build and real-platform smoke tests are required; report actual results, untested accessibility, native platform and operational work honestly. **Risks/open decisions:** metadata changes, stale snapshots, data quality, chart accessibility, legal review, deployment and automation remain open; consult the decision log before expanding coverage.
