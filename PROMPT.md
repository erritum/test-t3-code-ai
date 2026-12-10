# Build prompt: ABS Statistics Explorer

Copy everything in this file into T3 Code with the repository open. This prompt assumes **ABS means the Australian Bureau of Statistics**. If that assumption is wrong, stop and correct the data-source section before any code is written.

## 0. Operating rules for the coding agent

- Read `README.md` and every file in `docs/design/` before writing code. Those documents are the source of truth for scope, architecture, data, and quality.
- Work in the repository currently open in T3 Code. Inspect existing code, conventions and uncommitted changes first; do not overwrite or revert unrelated work. Keep changes reviewable.
- Do not ask a question for every detail. Make a sensible decision, record it in `docs/design/open-questions.md` with the reason, and continue. Stop only for a launch-blocking issue: wrong data source or licence, privacy/legal requirement, or an environment constraint that cannot be worked around.
- Prefer the simplest architecture that meets the requirements. Do not add microservices, a separate mobile backend, or infrastructure the design does not need.
- Leave the repository runnable and testable after every increment. Do not leave fake data, disabled features, or `TODO` stubs on the critical path.
- Update `docs/design/` in the same change whenever a decision changes. Do not let code and design drift.
- Never commit secrets. Keep credentials server-side. The ABS Data API did not require an API key at the time this design was written; verify the current requirement before relying on it.

## 1. Product goal

Build a cross-platform app that lets a person find an Australian Bureau of Statistics (ABS) statistic and plot it, or several statistics together, over the full period for which records exist. The app must work on Android, iOS, and web from one coherent product and codebase where practical.

The app is an exploration and communication tool, not a statistical consultancy. It must make the source, units, definitions, frequency, and limitations obvious, and it must not imply a forecast or an official endorsement.

## 2. Users and core journeys

Primary users:

1. **Curious member of the public** — wants to know how something changed, for example unemployment, CPI, population, or GDP, and to see the whole available history.
2. **Student or researcher** — wants to compare series, inspect the underlying observations, and download data for analysis.
3. **Professional or journalist** — wants a reliable chart with a source, a shareable link, and a clear data-range note.

Core journeys:

- **Discover:** search or browse by topic, keyword, or filter; choose a statistic; see its latest value and coverage.
- **Plot:** select one or more series; choose a time range and chart type; see the chart with units and source.
- **Compare:** overlay related series or index different series to a common base so differences in scale are visible.
- **Inspect:** open the observation table, check flags/gaps, and download the data.
- **Share:** copy a URL that reproduces the chart and its settings, or export an image/CSV.

## 3. MVP scope

### Must have

1. **Catalogue and search**
   - Design for metadata-driven discovery across ABS dataflows, including dataflow structure, ordered dimensions, codelists and valid series selections. Search by title, keyword, measurement, geography, frequency, and topic; start with a verified bounded collection, then expand beyond the curated slice.
   - Filters with clear counts and an active-filter summary.
   - Results show title, short description, latest value/period where available, and coverage.
   - Empty, loading, error, and no-results states.

2. **Series detail**
   - Full title, ABS table/dataflow reference, dimensions and codelists, unit, multiplier, frequency, earliest and latest observation, last updated, notes, and source link.
   - A preview chart and a link to the full chart.
   - A data-quality panel covering flags, breaks, revisions, and suppression where present.

3. **Charting**
   - Line and area charts for time series; bar/grouped bar for suitable categorical or annual comparisons.
   - One to many series; adjustable start/end dates; responsive layout.
   - Accessible tooltip/selection, axis labels with units, and a data table equivalent.
   - Clear handling of missing periods, breaks, and series that start at different dates.
   - Download the plotted observations as CSV.
   - Shareable URL encoding the selected series, range, and chart options.

4. **Compare/index**
   - Overlay multiple series.
   - Optional index-to-100 at a user-chosen base period.
   - Warn when series have different units or incompatible dimensions; do not silently plot different units on one axis.
   - Dual axes only as an explicit, labelled option with a warning; prefer indexed or separate panels.

5. **Saved charts and mobile**
   - Save/favourite charts on the device for the MVP; optional account-backed saved charts later.
   - Native iOS/Android experience with touch-friendly controls and a sensible navigation pattern.
   - Offline cache for the last viewed chart/series where practical; clear staleness indicators.

6. **Accessibility and clarity**
   - WCAG 2.2 AA target: keyboard access, screen-reader labels, focus states, contrast, touch targets, and reduced-motion support.
   - Charts must have a text alternative and a data table.
   - Plain-language explanations of units, indices, and revisions.
   - Australian English spelling and date/number conventions via `Intl`.

### Should have after the vertical slice

- Browsable topic collections and curated “start here” charts.
- Export to image/PDF (if the chosen chart library supports it reliably).
- Account-backed saved charts and share metadata.
- Comments/annotations for release dates or known breaks, clearly marked as metadata rather than statistical changes.
- A coverage/roadmap page showing what is catalogued and what is not.

### Non-goals for v1

- Forecasting, projections, or scenario modelling.
- Entering or editing statistical data.
- Claiming every ABS statistic or historical record is covered before verification. The product goal remains broad, metadata-driven support for all accessible ABS statistics; the first milestone may cover a bounded collection. Make catalogue and source gaps explicit, and provide a concrete expansion path rather than treating a curated shortlist as the final product.
- Full geographic maps, spatial analysis, or custom data uploads.
- Mandatory user accounts or personal data collection for basic use.
- A private/paid tier, analytics profiling, or social features.

## 4. Data requirements (ABS)

Use the official **ABS Data API** (SDMX 2.1 REST) as the initial source of record for machine-readable data. The ABS labels the service beta and warns that data and availability are not guaranteed; it does not establish coverage of every statistic or all historical records. Some older records or non-time-series statistics may only be available elsewhere: document these gaps and evaluate official alternatives, terms and formats before adding adapters. Never invent data or completeness. Do not scrape the ABS website as the primary ingestion path. Verify current endpoints, limits, and terms at build time; this design reflects the ABS Data API user guide consulted for the document.

Key operational constraints to design for:

- Base service: `https://data.api.abs.gov.au/rest/`.
- The API is SDMX 2.1-compliant and can return SDMX-ML, SDMX-JSON, or SDMX-CSV.
- As of the ABS guidance consulted, no API key was required after the move to a register-of-interest model; confirm current access terms before production.
- Response/time limits: the ABS guide describes a 30-second gateway limit and a 10 MB response limit; use compression and split upstream requests by period or dimension. Do not assume ABS supports pagination; pagination below applies to our own API.
- Data-key URL paths can exceed a practical limit; use wildcards/dimension subsetting rather than enormous keys.
- For full data extracts, the CSV format and `dimensionAtObservation=AllDimensions` can be used with the appropriate `Accept` header; still chunk by time and dimensions.

Ingestion requirements:

1. **Discover** dataflows and metadata (title, purpose, dimensions, codelists, frequency, units, updates). Build a catalogue with stable IDs and source URLs.
2. **Fetch** observations for each data flow or series in bounded chunks. Start from the earliest available period and continue to the latest, or request the full series where the response permits. Do not assume a common start date across statistics.
3. **Normalize** to a long-form model: one row per series/period observation, with dimensions, value, unit, flags/status, and period metadata. Preserve source codes and labels; never discard a code silently.
4. **Record provenance** for every load: dataflow/version, request parameters, retrieval time, row count, checksum/hash, status, and error details.
5. **Make ingestion idempotent.** Re-running a load must not duplicate observations. Upsert on a deterministic series/period key.
6. **Fail safely.** If a fetch or parse fails, keep the last good data, mark the run failed, and alert. Never wipe a catalogue because one request failed.
7. **Validate** row counts, duplicate keys, impossible values, period continuity, and series coverage. Publish data-quality warnings in the UI.
8. **Schedule** refreshes (for example daily or per ABS release cycle) and expose a manual refresh for support. Use a lock/overlap guard so runs do not collide.
9. **Support “since records began”**: show each series' earliest available observation; never hardcode a global start or infer the ABS historical record from a partially loaded cache. Default multi-series charts to the union of available histories, with gaps and per-series coverage visible. Offer a clearly labelled common-overlap range as an option, and report incomplete or unknown coverage honestly.

Data model (minimum):

- `dataflow`: ABS dataflow/table ID, version, title, description, frequency, topics, source URL, status.
- `dimension`: dataflow ID, position, name, concept, codelist reference.
- `series`: deterministic key from dataflow + dimension members; title/labels, unit, multiplier, status, earliest/latest period, observation count.
- `observation`: series ID, period start/end, period type, value, status/flags, ingested_at, source revision.
- `ingest_run`: run metadata, request, counts, status, error, checksum.
- `search_document`/index fields: title, notes, keywords, dimension labels, facets.

Do not store personal data. ABS statistics are aggregate; if a future source contains small-cell or confidential data, apply the provider's suppression and access rules before display.

## 5. UX direction (Google/Material patterns)

For the product UI, propose Material Design 3 as a starting point for Android and web, with iOS Human Interface Guidelines adaptations where useful. This is a design option, not a requirement implied by Google-style documents: document the trade-offs and adapt if another design better meets platform or accessibility needs. Do not use Google logos or imply affiliation.

Design requirements:

- **Design tokens:** colour roles (primary, secondary, tertiary, surface, surface-container, outline, error), light/dark schemes, typographic scale, 4/8dp spacing grid, corner radii, elevation, and motion durations. Theme through a single token package.
- **Layout:** mobile bottom navigation (Discover, Saved, Settings) or equivalent; web sidebar + main content; tablet responsive two-pane layout. Charts reflow rather than scroll horizontally by default.
- **Components:** search field, filter chips/sheets, statistic cards with sparklines, data-rich list rows, top/app bars, bottom sheets for filters and series selection, empty/error states, and a chart legend.
- **Chart interaction:** tap/drag to inspect, pinch/zoom or range selector where appropriate, clear selected-series labels, and a visible data table toggle.
- **Copy:** plain language first; technical terms on second use. Always show unit, frequency, source, and coverage. Avoid “since records began” unless the data actually supports that claim for the series.
- **States:** skeleton loading, empty search, no data for the range, partial coverage, API error with retry, stale cache, and rate-limit/upgrade states.
- **Accessibility:** semantic headings, labels, focus order, 48dp touch targets, contrast, not colour-only encoding, screen-reader chart summaries, and a data table alternative. Test with VoiceOver/TalkBack and keyboard.
- **Responsive:** phone first; tablet and web use the same information architecture with larger layouts and keyboard shortcuts.

Key screens:

1. **Discover/Home** — search, recent/saved, curated collections, data freshness.
2. **Search results** — filters, result list, sort, active filters.
3. **Series detail** — metadata, preview chart, coverage/quality, actions.
4. **Chart builder** — add/remove series, time range, chart type, axis/options, compare/index.
5. **Chart view** — the main chart, legend, tooltip, data table, download/share.
6. **Saved** — device/account saved charts with last-viewed and freshness.
7. **Settings/About** — source/licence/attribution, data notes, refresh status, accessibility/privacy.

## 6. Technology outline

Use a TypeScript-first monorepo with a shared domain/API layer. A concrete starting point:

- **Monorepo:** pnpm workspaces + Turborepo; strict TypeScript; conventional commits.
- **App:** Expo + expo-router for iOS, Android, and web (react-native-web), with one product experience and platform-adaptive navigation.
- **API:** a small TypeScript HTTP API hosting tRPC procedures (Hono or equivalent), with Zod validation at every boundary.
- **Database:** PostgreSQL as the system of record; Prisma (or another well-maintained typed ORM) for schema/migrations. Use database constraints for uniqueness and referential integrity.
- **Search:** PostgreSQL full-text search and trigram indexes for the MVP; add a dedicated search engine only if measurements prove it necessary.
- **Ingestion:** a separate worker/process using the ABS Data API, with a Postgres-backed job queue or scheduled job; keep ingestion separate from the request path. Use a typed SDMX/CSV parser and fixtures; do not hand-roll SDMX without tests.
- **Styling:** NativeWind/Tailwind-style utility styling with a shared token package; platform-specific primitives where native conventions require them. Alternatively, a cross-platform UI library if it demonstrably meets the accessibility and chart requirements. Do not choose a UI kit only because it is popular.
- **Charts:** a renderer abstraction with a shared chart specification. Candidate web renderer: Recharts/Visx; candidate native renderer: Victory Native or a native chart library. Verify the chosen library works on the target web/native stacks before committing; provide a data table fallback regardless.
- **State/data fetching:** TanStack Query for server state; local UI state for filters/draft charts; URL state for shareable chart views.
- **Testing:** Vitest for units, testing-library for components, Playwright for web E2E, and Maestro/Detox or equivalent for mobile smoke flows. Contract tests for tRPC; data-quality tests for ingestion.
- **Quality:** ESLint + Prettier, `tsc --noEmit`, automated tests, production builds, and CI on every change.
- **Observability:** structured logs with request IDs, error tracking, metrics for latency/errors/ingestion freshness, and alerts on failed refreshes or data-coverage drops.
- **Deployment:** containerize the API/web where appropriate; use a managed PostgreSQL and a mobile build service (for example EAS Build) for iOS/Android distribution. Choose the host based on cost, latency, privacy, and operational capacity; document the choice. Do not claim compliance, residency, or certification without evidence.
- **Local run:** documented commands for install, dev, migrations, seed/catalogue load, tests, and mobile emulation. The app must not require a paid service for the core demo if a seeded catalogue is available.

## 7. API and data contracts

Expose typed tRPC procedures (or an equivalent typed API) with clear contracts:

- `search.statistics`: query, filters, pagination/cursor; stable ordering; result metadata.
- `catalog.getDataflows` / `getFacets`: catalogue and filter options.
- `statistics.getSeries`: series by ID, including metadata and coverage.
- `statistics.getObservations`: series ID, start/end, limit/pagination; deterministic order.
- `statistics.getSeriesBatch`: for chart rendering of up to a bounded number of series.
- `chart.share` (optional): create/return a share reference if server-side sharing is required; otherwise encode state in the URL.

Requirements:

- Validate all inputs with Zod; reject malformed dates, unknown series, and nonsensical ranges with typed errors.
- Paginate large observation sets; never return an unbounded table.
- Use database indexes for series keys, periods, and search; add query performance budgets.
- Return metadata needed for display (unit, frequency, source, flags, coverage) so clients do not guess.
- Cache immutable/hashable data appropriately; set cache headers deliberately.
- Do not expose raw stack traces, internal IDs, or credentials to clients.
- Define error codes and user-friendly messages.
- Version the API only when necessary; prefer additive changes.

## 8. Coding standards (Google style)

Follow Google's published style guides for the languages used, and encode them in tooling:

- TypeScript/JavaScript: Google TypeScript/JavaScript Style Guide.
- Web markup/styles: Google HTML/CSS Style Guide where relevant.
- Any Python ingestion code: Google Python Style Guide.
- Any native Kotlin/Swift code: Google's Kotlin/Swift style guides.
- General: clarity, consistency, small functions, explicit error handling, meaningful names, and comments that explain why rather than what.

Practical repo rules:

- Strict TypeScript; avoid `any`; use `unknown` plus narrowing; no floating promises; prefer `async/await`.
- Configure formatting and linting to follow the selected Google guide where feasible, including two-space indentation and single-quoted strings where applicable. List and justify framework or formatter exceptions in `CONTRIBUTING.md`; do not claim full compliance merely because Prettier runs.
- Follow the guide's naming rules. Keep component and module conventions consistent; document the repo's file-naming convention in `CONTRIBUTING.md`.
- Keep business logic testable and free of UI/framework coupling where possible. Put period/date, series-key, indexing, and data-normalization logic in pure modules with unit tests.
- Validate at boundaries (API inputs, ingestion records, environment variables). Trust internal types only inside the application.
- Handle failures explicitly; never swallow errors. User-facing messages must be specific but non-sensitive.
- Keep secrets server-side; use environment variables or a secret manager; fail fast if required configuration is missing.
- Write tests for date/period boundaries, missing data, series with different start dates, unit mismatches, and duplicate ingestion.
- Accessibility and performance are acceptance criteria, not follow-up tasks.
- Update design docs and this prompt's assumptions when the stack or scope changes.

## 9. Delivery plan

1. **Foundation:** scaffold monorepo, CI, typecheck/lint/test, design tokens, navigation shells for web/iOS/Android, and a health endpoint.
2. **Vertical slice:** ingest one well-bounded ABS collection into the catalogue/database; build search, series detail, and a single-series chart on web and one native platform. Validate data and UX end to end.
3. **Cross-platform complete slice:** port the slice to the other native platform and web; add share URL, CSV download, accessibility pass, and data-quality states.
4. **Compare/index and saved charts:** multiple series, indexing, warnings, local saves, offline cache.
5. **Catalogue expansion:** add collections in priority order; maintain coverage documentation and ingestion jobs.
6. **Hardening:** performance, accessibility, security/privacy review, observability, load/soak tests, and release pipeline.
7. **Launch:** internal beta, feedback, staged rollout, monitoring, rollback plan.

Each phase must have acceptance criteria and a working demo. Do not expand the catalogue until the ingestion and data-quality path is reliable.

## 10. Acceptance criteria / definition of done

### Milestones and final acceptance

The first milestone requires the end-to-end flow on web and at least one native platform; explicitly report what is not yet implemented or tested. **Final cross-platform acceptance** requires builds and primary flows verified separately on web, Android and iOS; a web build does not prove a native device run. If a platform cannot be tested (for example, iOS builds on a Windows-only machine without a suitable remote build service), report the blocker and evidence honestly rather than claiming completion.

The app is done for the final release when:

- A user can find a statistic on web, Android and iOS, open it, and see correct metadata and a chart over the series' available range.
- Multi-series comparison and indexing work, with clear unit/incompatibility warnings.
- Data matches the ABS source for a sampled set of series/periods within documented tolerances; gaps and flags are visible.
- The share URL reproduces the chart/settings on web, Android and iOS; test universal/app links, cold starts, and fallback when the app is not installed.
- CSV export contains the plotted observations and a clear source/coverage note.
- Keyboard, screen-reader, contrast, and touch-target checks pass for the primary flows.
- Tests pass: typecheck, lint, unit, integration, data-quality, and critical E2E. Production builds succeed.
- The app shows source, licence/attribution, last refreshed, coverage, and known limitations.
- No secrets are committed; ingestion failure preserves last-good data and alerts.
- Design docs are updated to match the implementation.

## 11. Guardrails

- Do not claim the app is an official ABS product or endorsed by the ABS. Use clear attribution and link to ABS.
- Do not present a derived/indexed series as an official ABS statistic; label it as user-derived.
- Do not use misleading dual axes, truncated axes without labels, or units that mix incompatible measures.
- Do not silently drop observations or flags. If data cannot be represented, show a warning.
- Do not overstate coverage. Show what is catalogued and what is not.
- Do not collect personal data for basic use. If accounts are added, minimize data, document retention, and obtain appropriate consent.
- Do not use a scraped source or an unofficial mirror for production data.
- Do not add microservices or infrastructure without a measured need.
- If a requirement cannot be met within the project constraints, say so plainly and propose the smallest viable alternative.

## 12. First actions

1. Read `README.md` and `docs/design/`.
2. Inspect the repository and confirm the toolchain available.
3. Review and update the existing design documents before coding. For each major design, include status, owner/reviewers, audience, problem, goals and non-goals, requirements, architecture and alternatives, data/API flows, security/privacy, reliability, tests/rollout, risks and open decisions. Write clear Google-inspired documents, not purported official Google templates.
4. Update `docs/design/open-questions.md` with assumptions/blocking decisions.
5. Scaffold the monorepo and CI baseline.
6. Implement and verify the vertical slice for one ABS collection; continue through the phased plan as far as the environment and available permissions allow. Report actual tests, builds, platform coverage and blockers separately.

## 13. References for the agent

- [ABS Data API guide](https://www.abs.gov.au/statistics/application-programming-interfaces-apis/data-api-user-guide), [API usage](https://www.abs.gov.au/statistics/application-programming-interfaces-apis/data-api-user-guide/using-api), and [limits/troubleshooting](https://www.abs.gov.au/statistics/application-programming-interfaces-apis/data-api-user-guide/troubleshooting).
- [Google TypeScript/JavaScript style guide](https://google.github.io/styleguide/tsguide.html) and [Google HTML/CSS style guide](https://google.github.io/styleguide/htmlcssguide.html).
- [Google technical writing: documents](https://developers.google.com/tech-writing/one/documents) and [developer documentation style guide](https://developers.google.com/style).
- [Software Engineering at Google: documentation](https://abseil.io/resources/swe-book/html/ch10.html) and [Building Secure and Reliable Systems: design trade-offs](https://google.github.io/building-secure-and-reliable-systems/raw/ch04.html). These inform the document structure; they are not an official company-wide template.
