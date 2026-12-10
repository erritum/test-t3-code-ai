# ABS Statistics Explorer — Master Design Document

| | |
|---|---|
| **Title** | ABS Statistics Explorer |
| **Authors** | AI drafting assistant; human product/technical owner TBD |
| **Created** | 10 December 2026 |
| **Status** | Draft for review |
| **Revision** | 1.0 |
| **Reviewers** | Product, data/statistical, engineering, accessibility/security (TBD) |
| **Applies to** | Web, Android, iOS |

> This is a Google-inspired design document, not an official Google template or an ABS document. It uses the structure and review discipline common in Google engineering design docs. Material Design 3 is used as a design pattern for Android/web; iOS Human Interface Guidelines are used where they materially improve the iOS experience. The app is not affiliated with or endorsed by the ABS.

## 1. Summary

Build a cross-platform web and mobile app that lets a user discover an Australian Bureau of Statistics (ABS) statistic and plot it, or several statistics together, across the full period for which records exist. The app needs a verified data catalogue, an ingestion pipeline for the official ABS Data API, a typed API, and a responsive chart experience with accessible data-table alternatives.

The first release is a narrow vertical slice: one or a few well-bounded ABS collections, reliable ingestion, search, series detail, charting, comparison/indexing, CSV export, and shareable links. Catalogue expansion follows once the data path is trustworthy.

## 2. Objective and non-goals

### Objective

1. Let a user find a relevant ABS statistic by keyword, topic, or filters.
2. Show the statistic's metadata, coverage, latest value, and data-quality notes clearly.
3. Plot one or more series over their available history, with units and source visible.
4. Compare series, including an optional index-to-100 view, without misleading the user.
5. Let a user inspect observations, download CSV, and share a reproducible chart link.
6. Work credibly on Android, iOS, and web, with accessibility and performance appropriate to each.

### Non-goals

- Forecasting, projections, or statistical modelling.
- Entering, editing, or validating statistical data.
- Claiming complete coverage of every ABS statistic at launch. Aim for broad, metadata-driven discovery and plotting of accessible ABS dataflows, while stating what is verified, unavailable, or not yet supported and publishing a coverage roadmap.
- Mandatory accounts or personal data for basic use.
- Custom data uploads, GIS/spatial analysis, or a full statistical workbench.
- Official ABS branding, affiliation, or endorsement.

## 3. Context and background

ABS publishes large volumes of aggregate statistics across many collections, frequencies, geographies, and classifications. The value for a general user is often not the raw table but a clear answer to “how has this changed, and how does it compare with something else?” That requires finding the right series, understanding its dimensions and units, and plotting a comparable time range.

The ABS Data API is designated beta, may not be up to date, and its availability is not guaranteed.[1] It does not establish coverage of all ABS publications or all historical records. The API has documented gateway and request limits, so coverage must be demonstrated per series and gaps made explicit.[2]

“Since records began” is a per-series property, not a global property. Some series begin decades ago; others begin recently; some are revised or rebased. The app must show each series' earliest available observation and avoid a hardcoded global start date.

### Assumptions and unknowns

- ABS means the Australian Bureau of Statistics.
- The app is public/read-only for the MVP; no user accounts are required to view or share charts.
- The ABS Data API remains the primary machine-readable source; website scraping is not acceptable for production ingestion.
- A managed PostgreSQL database and a mobile build service are acceptable, but the final host should be chosen against cost, latency, privacy, and operational capacity.
- Current ABS API access requirements, limits, and licence/attribution terms must be re-verified before launch.

## 4. Requirements

### 4.1 Functional requirements

| ID | Requirement |
|---|---|
| F1 | Search the catalogue by title, keyword, and synonyms; filter by topic, frequency, geography, measurement, and unit where applicable. |
| F2 | Show results with title, short description, latest value/period when available, and coverage. |
| F3 | Show series metadata: ABS reference, dataflow/table, dimensions, unit, multiplier, frequency, earliest/latest period, last updated, notes, and source link. |
| F4 | Plot one or more series with line/area (and suitable bar/grouped-bar) over an adjustable time range. |
| F5 | Handle series with different start dates, missing periods, breaks, and flags without silently interpolating. |
| F6 | Compare series visually; support optional index-to-100 at a chosen base period. |
| F7 | Warn when series have incompatible units/dimensions; avoid mixing units on one axis without an explicit, labelled design. |
| F8 | Provide an observation table and CSV export of the plotted data. |
| F9 | Provide a shareable URL that reproduces the selected series, range, and chart options on web and at least one native app. |
| F10 | Save/favourite charts on the device for MVP; optional account-backed saves later. |
| F11 | Provide clear loading, empty, error, stale-cache, partial-coverage, and rate-limit states. |
| F12 | Support Android, iOS, and web with adaptive navigation and layout. |
| F13 | Meet WCAG 2.2 AA for primary flows, including keyboard, screen reader, contrast, focus, touch target, and reduced-motion requirements. |
| F14 | Show source, attribution/licence, last refreshed, coverage, and known limitations. |

### 4.2 Non-functional requirements

- **Accuracy:** sampled data must match the ABS source within documented tolerances; ingestion must preserve flags, units, and periods.
- **Reliability:** a failed ingestion or upstream request must not destroy last-good data or the catalogue.
- **Performance:** web first contentful/chart interaction budgets to be set after a baseline; native cold start and chart render must be acceptable on mid-range devices. Use explicit budgets, not vibes.
- **Accessibility:** WCAG 2.2 AA target; automated plus manual checks.
- **Security:** TLS, least-privilege database access, server-side secrets, input validation, rate limiting, and no secrets in client bundles.
- **Maintainability:** strict TypeScript, automated lint/format/typecheck, tests, and documented architecture.
- **Observability:** structured logs, request IDs, error tracking, ingestion freshness metrics, and alerts.
- **Cost:** a demonstrable MVP cost ceiling and a path to grow catalogue coverage without proportional infrastructure cost.

### 4.3 Success measures (targets, not claims)

- A new user can reach a chart from a search query in a small number of steps on mobile and web.
- Chart load time is acceptable on the chosen target devices/networks (set budgets after baseline).
- Data reconciliation passes for a sampled set of series/periods.
- Critical accessibility checks pass; manual screen-reader walkthrough has no blocking issues.
- Crash-free/error-rate and ingestion-success targets set during beta.
- Search success: user selects a relevant result or submits feedback; track search refinements and zero-result rates.

## 5. Design overview

```mermaid
flowchart LR
  subgraph Clients
    Web[Expo Web]
    iOS[iOS]
    Android[Android]
  end

  subgraph App
    Router[Expo Router / app]
    Query[TanStack Query]
    Chart[Chart spec + renderers]
  end

  subgraph Backend
    API[Typed API / tRPC]
    DB[(PostgreSQL)]
    Jobs[Job scheduler/queue]
    Ingest[Ingestion worker]
  end

  ABS[ABS Data API / SDMX]

  Web --> Router
  iOS --> Router
  Android --> Router
  Router --> Query
  Query --> API
  Chart --> Query
  API --> DB
  Jobs --> Ingest
  Ingest --> ABS
  Ingest --> DB
  DB --> API
```

The client applications share domain logic, API types, design tokens, and chart specifications. UI primitives may differ by platform to respect native conventions and accessibility behavior. The API and ingestion worker are server-side; the ABS key/credentials, if any, are never in the client.

### Design principles

1. **Source first.** Every chart states what it is, what it measures, the unit, the period, and where it came from.
2. **Truthful comparison.** Different units or incompatible dimensions are labelled or separated; indexing is explicit and user-controlled.
3. **Full context.** Show coverage and gaps, not just a pretty line.
4. **One product, adaptive platforms.** Shared information architecture and tokens; platform-appropriate navigation and controls.
5. **Accessible by default.** Data tables, text alternatives, keyboard, and contrast are part of the chart feature, not an afterthought.
6. **Reversible changes.** Ingestion is idempotent; deployments can be rolled back; feature flags isolate risky work.

## 6. Product design

See [`01-product-design.md`](./01-product-design.md) for users, journeys, information architecture, screens, Material Design 3 patterns, responsive behavior, copy principles, and accessibility requirements.

## 7. Technical design

See [`02-technical-design.md`](./02-technical-design.md) for the monorepo, clients, API, database, search, ingestion, charts, state, testing, deployment, observability, and security architecture.

## 8. Data design

See [`03-data-design.md`](./03-data-design.md) for the ABS source model, canonical schema, ingestion pipeline, chunking/limits, provenance, quality checks, and “since records began” behavior.

## 9. API design

See [`04-api-design.md`](./04-api-design.md) for tRPC procedures, validation, pagination, caching, errors, and share-state design.

## 10. Security and privacy

- Public read-only MVP; no account or personal data required.
- Server-side ingestion and API keys/secrets; no client secrets.
- Least-privilege database roles; parameterized queries via the ORM; no raw SQL from user input.
- Validate and bound all inputs; rate-limit search/chart endpoints; protect against abuse.
- Strip sensitive internals from logs and error responses; use request IDs for support.
- Publish a privacy policy and attribution/licence information. If accounts/analytics are added, minimize collection and document retention.
- Threat-model the ingestion worker, API, share links, and file exports. Review before launch.
- Comply with ABS terms and attribution requirements; verify current licence terms. Do not imply endorsement.

## 11. Reliability, performance, and cost

- Ingestion runs in a worker with overlap locks; last-good data remains available on failure.
- API caches appropriate immutable data and sets cache headers; upstream failures return clear errors.
- Observability includes ingestion success/freshness, API error/latency, chart payload sizes, and mobile crash/performance signals.
- Set performance budgets after a baseline on representative devices/networks. Optimize payload size, query plans, and chart render cost.
- Cost model: managed database, API host, mobile build/distribution, storage, and any third-party services. Keep catalogue growth incremental and avoid per-request ABS API calls when cached data is sufficient.
- Backups and restore procedure; recovery objectives to be defined and tested before launch.

## 12. Alternatives considered

| Option | Advantages | Disadvantages | Decision |
|---|---|---|---|
| Next.js web only / PWA | Simpler web/SEO; familiar T3 stack | Weaker native UX/device features; separate work for true stores | Not sufficient for native-first requirement |
| Expo/React Native for all platforms, including web | One codebase; strong native fidelity; web via RN Web | Web SEO/SSR and desktop polish need care; some libraries differ | Recommended with a web-aware architecture and SEO plan if public discovery matters |
| Next.js web + separate Expo native app, shared API | Best of both; native and web can optimize independently | More apps/UI code; shared UI is harder | Viable fallback if web SEO/desktop is critical |
| Static/precomputed charts | Very fast/cheap | Poor search/flexibility; catalogue changes require rebuilds | Not suitable for “any statistic” |
| Direct ABS API calls from client | Simple prototype | Rate limits, CORS, secrets/caching, no catalogue, poor offline | Prototype only; not production |
| Ingest every ABS table immediately | Broad coverage | Huge, expensive, quality risk; unclear user value | Phase later, prioritized |

The recommended path uses Expo for the client experience and a typed server/API with PostgreSQL, with ingestion separated from the request path. If web SEO or desktop parity becomes a hard requirement, add a Next.js web app against the same API/domain layer rather than rewriting the product.

## 13. Failure modes and mitigation

| Failure | Impact | Mitigation |
|---|---|---|
| ABS API unavailable/timeout | Stale or missing data | Show last refreshed; retry/backoff; keep last-good; alert |
| Response too large / URL too long | Failed ingestion | Chunk by time/dimensions; use wildcards; CSV/full extracts where appropriate |
| Schema/codelist change | Bad normalization or search | Versioned catalogue; validation; quarantine records; alert |
| Series starts differ / gaps | Misleading line | Show availability; start at overlap only when labelled; no interpolation unless explicit |
| Unit mismatch | False comparison | Warn/block; offer indexing or separate panels; label axes |
| Duplicate ingestion | Data bloat/cost | Deterministic keys, upserts, run checks |
| Mobile offline | No view | Cache last chart/series; stale indicator; retry |
| Search poor quality | Low task success | Synonyms, facets, feedback, relevance tuning, curated collections |
| Abuse/rate limits | Cost/outage | Rate limits, caching, quotas, monitoring |
| Licence/attribution error | Legal/reputational | Source/licence panel; legal review; versioned attribution |

## 14. Testing and rollout

- **Unit:** period/date handling, series-key hashing, indexing, data normalization, filtering, chart-spec construction.
- **Integration/API:** tRPC procedures with a test database; validation; pagination; errors.
- **Data:** fixtures for SDMX/CSV; row counts; duplicates; gaps; flags; source reconciliation; “earliest period” behavior.
- **Component/E2E:** web Playwright critical flows; mobile smoke/flow tests (Maestro/Detox or equivalent); accessibility automated checks plus manual screen-reader/keyboard tests.
- **Performance/security:** budgets, payload/query checks, dependency/secret scanning, threat model review.
- **CI:** typecheck, lint, format check, tests, build, and critical E2E on changes; scheduled ingestion health checks.
- **Rollout:** internal technical demo → internal beta with curated data → closed beta → staged public rollout. Feature flags for risky changes; monitored rollback. Publish data freshness and known limitations.

See [`05-testing-ops.md`](./05-testing-ops.md) for the detailed matrix and operational runbooks.

## 15. Open questions and decisions needed

1. Which ABS collections/topics are in the initial catalogue? “Any” needs a prioritized coverage list and licence review.
2. Is public SEO/desktop parity a hard requirement? If yes, evaluate a Next.js web app alongside Expo.
3. Are accounts/saved charts required at launch, or is device-local saving sufficient?
4. What are the hosting, budget, and data-residency constraints?
5. Is offline use required on mobile, and for how long?
6. Which chart library/renderer is verified on both web and native? This must be tested before committing.
7. What image/PDF export requirements exist, if any?
8. What are the ABS attribution/licence requirements and any redistribution restrictions?
9. What are the release processes for iOS/Android and the update/rollback policy?

Record decisions and dates in `open-questions.md`; do not leave hidden assumptions in code.

## 16. Appendices

### 16.1 Traceability matrix (example)

| User journey | Requirement | Primary verification |
|---|---|---|
| Find a statistic | F1, F2 | Search E2E, relevance/zero-result monitoring |
| View metadata/coverage | F3 | Series detail E2E, data-quality tests |
| Plot a series | F4, F5 | Chart E2E, data reconciliation |
| Compare/index | F6, F7 | Unit/gap tests, visual/accessibility checks |
| Inspect/download | F8 | CSV test, table E2E |
| Share | F9 | URL round-trip web/native test |
| Save | F10 | Local storage/restore test |
| Accessible chart | F13 | axe, screen reader, keyboard, manual |
| Source/truthfulness | F14 | Metadata/copy review, licence check |

### 16.3 References

[1] https://www.abs.gov.au/statistics/application-programming-interfaces-apis/data-api-user-guide

[2] https://www.abs.gov.au/statistics/application-programming-interfaces-apis/data-api-user-guide/troubleshooting

Re-verify ABS endpoints, access models, and limits before implementation.

### 16.2 Glossary

- **ABS:** Australian Bureau of Statistics.
- **Dataflow:** an ABS SDMX construct representing a dataset/collection and its structure.
- **Series:** a uniquely identified set of observations across dimensions.
- **Observation:** one value at one period for one series.
- **SDMX:** Statistical Data and Metadata eXchange.
- **Index-to-100:** a derived scale where a chosen base period equals 100, used for comparison.
- **Material Design 3:** Google's design system/pattern set used as an inspiration for Android/web UI.

## Implementation status — first working increment (2026-12-10)

**Status:** provisional local prototype, not a production or release-approved implementation. **Owner/reviewers:** engineering implementation; product, data, accessibility, security and legal reviewers to be assigned. **Audience:** the discipline(s) named above and contributors evaluating the demo.

The current implementation deliberately narrows the preceding target design: one CPI 2.0.0 quarterly all-groups Australia series, a manually refreshed validated local snapshot and one shared Expo web/native UI. This is not a full metadata-driven catalogue, hosted API, database, scheduler, or evidence of complete ABS historical coverage. The original sections describe the intended architecture and later requirements, not features already delivered. See [the decision log](./open-questions.md) and repository README for the actual implementation, operating commands, tests, limits, and release blockers.

**Alternatives and trade-off:** a database/API/automated worker remains the production direction; the snapshot makes the bounded demo runnable without a paid service, but requires manual refresh, has no server-side query/monitoring or revision history, and can become stale. Direct client calls to ABS were rejected due to availability and platform/network variability. This prototype stores no personal data; no secrets are needed. Treat source strings as untrusted, retain status/notes, do not claim official endorsement, and review API licence/attribution before redistribution.

**Data flow and reliability:** a separate ingestion command requests the pinned official ABS CSV selection, validates rows and coverage, records provenance and replaces the last-good snapshot only after success. A failed refresh leaves it unchanged. Period gaps and null/flagged observations must not be interpolated. Availability before the returned first observation remains unknown. **Rollout/tests:** unit tests for parsing, periods and gaps, web build and real-platform smoke tests are required; report actual results, untested accessibility, native platform and operational work honestly. **Risks/open decisions:** metadata changes, stale snapshots, data quality, chart accessibility, legal review, deployment and automation remain open; consult the decision log before expanding coverage.
