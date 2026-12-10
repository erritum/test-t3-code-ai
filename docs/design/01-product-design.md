# ABS Statistics Explorer — Product and UX Design

| | |
|---|---|
| **Document** | Product/UX design |
| **Parent** | [Master design document](./00-design-doc.md) |
| **Status** | Draft |
| **Revision** | 1.0 |
| **Audience** | Product, design, engineering, accessibility, research |

> Google-inspired design using Material Design 3 patterns for Android/web, with iOS Human Interface Guidelines adaptations. This is not an official Google or ABS product.

## 1. Product summary

Help a user find an ABS statistic and understand/plot it over its full available history. The app should feel like a trustworthy data explorer: fast search, clear context, honest coverage, and charts that are easy to inspect, compare, and share.

## 2. Users and jobs

| Person | Job to be done | Frustration to avoid |
|---|---|---|
| Curious member of the public | “What has happened to X, and how far back does it go?” | Confusion about units, dates, or whether a chart is complete |
| Student/researcher | “Show me this series and related series so I can compare/export them.” | Hidden metadata, inconsistent charts, hard-to-use downloads |
| Journalist/professional | “Give me a reliable, source-cited chart I can share.” | Misleading axes, missing context, links that break |

Context: many users are on mobile, often one-handed, sometimes on a slow connection; others use web/tablet with a keyboard. Users may not know ABS terminology. “Statistic” can mean a table, a measure, or a series; the UI should bridge those concepts.

## 3. Core journeys

1. **Discover → plot**
   - Search or browse → result → series detail → chart.
2. **Compare → share**
   - Add a second/third series → choose range/options → chart → copy share link or download CSV.
3. **Inspect → verify**
   - Open data table/flags → check coverage/source → return to chart.
4. **Return**
   - Saved chart → reopen with same settings; or search by title/keyword.

Success is a user who can answer “what changed, over what period, measured how, and where did it come from?” without contacting support.

## 4. Information architecture

```
Discover (Home)
├── Search
├── Curated collections / topics
├── Saved charts
└── Settings / About

Series detail
├── Summary + preview chart
├── Metadata/coverage/quality
├── Full chart / chart builder
└── Actions (save, compare, download, share)

Chart view
├── Chart
├── Legend/selected series
├── Controls (range, type, index)
├── Data table
└── Share/export
```

Mobile: bottom tab bar with Discover, Saved, Settings. Series detail and chart are pushed screens; filters/series selection use bottom sheets. Web: left navigation/sidebar with Discover, Saved, Settings; content area; chart controls in a toolbar or side panel depending on width. Tablet: two-pane layout (list/detail or chart/controls) when breakpoints allow.

## 5. Key screens

### 5.1 Discover / Home

- Search field with placeholder like “Search statistics, e.g. unemployment, CPI, population.”
- Recent/saved charts (if any), curated “start here” collections, and data-freshness note.
- Prominent source/attribution link.
- Empty state: “Start with a search or browse a collection.”
- Loading: skeletons that preserve layout.
- Error: retry, explain that data may be temporarily unavailable, and show last refresh if known.

### 5.2 Search results

- Search input, active filters summary, clear-all.
- Filters: topic, frequency, geography, measurement/unit, maybe publisher/source (ABS only).
- Result row/card: title, short description, latest value/period, coverage (earliest–latest), sparkline if available, “Open” affordance.
- Sort by relevance/latest/ A–Z where useful; show result count.
- No results: suggestions, clear filters, browse collections.
- Loading and error states with retry.
- Infinite scroll or pagination with a clear end; do not surprise users with unbounded loading.

### 5.3 Series detail

- Title, plain-language summary, ABS reference/table, source link.
- Key facts: frequency, unit, multiplier, geography, dimensions, earliest/latest observation, last updated.
- Preview chart (if data available) with “Full chart.”
- Data-quality panel: flags, breaks, revisions, suppression, missing periods.
- Actions: open chart, save, compare, download (if appropriate), share.
- Notes/definitions in expandable sections; avoid jargon dumps.
- If no data: explain why and show what is available.

### 5.4 Chart builder

- Add series by search/pick; selected series chips with remove.
- Time range presets (available range, 1/3/5/10 years, custom) plus custom start/end.
- Chart type (line/area; bar/grouped bar where suitable).
- Axis/options: labels, units, stacked/grouped, index-to-100 with base period.
- Clear warnings for mixed units/incompatible dimensions; require confirmation or change selection.
- Responsive preview; apply/edit.
- Validation: at least one series; range within availability; no ambiguous custom dates.

### 5.5 Chart view

- Chart with readable axes, units, legend, and direct labels where possible.
- Tooltip/selection with period, value, and series label.
- Range/zoom controls and a data-table toggle.
- State messages: no data in range, partial coverage, stale data, error.
- Actions: download CSV, copy share link, save, export image (if supported).
- A text summary for screen readers: what the chart shows, key trend, coverage, and source.

### 5.6 Saved

- Saved charts with title, thumbnail/preview, last updated, freshness.
- Rename/organize? Keep MVP simple: unsave, open, share.
- Empty state.

### 5.7 Settings/About

- Data source, attribution/licence, last refreshed, ingestion status (appropriate to audience).
- Privacy, accessibility, contact/report a data issue.
- Clear “not official/endorsed” statement if applicable.

## 6. Material Design 3 patterns applied

Use Material 3 as a cohesive Android/web pattern set; adapt to iOS conventions where appropriate.

- **Color:** tonal color roles (primary/secondary/tertiary, surface/container, outline, error) with light/dark schemes. Do not rely on color alone for series; use distinct line styles/markers and direct labels. Ensure chart contrast and color-vision deficiency safety.
- **Typography:** a clear type scale for headlines, titles, body, labels, and data. Numeric data should be tabular/monospaced where alignment matters. Support dynamic type/text scaling on mobile; chart labels must reflow or be hidden gracefully.
- **Shape/elevation:** consistent radii and surface containers; avoid heavy shadows; use elevation/subtle borders for data cards. Charts should sit on a surface with clear padding.
- **Components:**
  - Search: prominent search field; filter chips/sheets.
  - Cards/list rows: statistic cards with sparkline; result rows with clear affordances.
  - Navigation: bottom navigation on mobile; sidebar on web. Use standard iOS tab/bar patterns on iOS.
  - Bottom sheets: filters, series picker, range options; dismissible; accessible.
  - Buttons/fab: primary action per screen; avoid competing CTAs.
  - Snackbar/toast: confirmations and errors, with retry where relevant.
  - Progress/empty/error states: skeletons, inline notices, retry.
- **Motion:** short, purposeful transitions; respect reduced motion. Chart transitions should not obscure data changes; avoid continuous animation on data updates.
- **Layout:** 4/8dp spacing grid; consistent padding; responsive breakpoints; charts should not be cramped. On web, use a wider layout and keyboard shortcuts (e.g., `/` focus search, `d` data table) only if discoverable.

### Platform adaptation

- **Android/web:** Material 3 top/app bars, bottom navigation, chips, dialogs/bottom sheets, touch/pointer interactions.
- **iOS:** standard tab bar, navigation stack, large titles where appropriate, system buttons/selection controls; keep the data/chart behavior consistent. Do not force Android patterns onto iOS.
- **Web:** sidebar/toolbar, hover states, keyboard focus, responsive breakpoints; avoid hover-only information.

## 7. Chart and data-ink principles

- Title states the question and the measure; subtitle states period/source/unit.
- Use the simplest chart that answers the question. Time series: line/area. Comparison of categories: bar. Avoid pie charts for many series.
- Direct labels/legend; keep legends manageable; prioritize the series the user selected.
- Axis scales: start at zero for bars; for lines, use a clear, honest scale and label it. Do not truncate in a way that exaggerates change without a clear note.
- Missing data: show gaps/breaks; do not connect across unexplained breaks. If interpolation is used, label it explicitly.
- Multi-series: limit clutter; offer emphasis/focus, direct labels, and a data table.
- Indexing: make clear the base period and that the index is user-derived.
- Download: CSV of plotted observations with metadata/comment header or a companion metadata file; include source and retrieval date.
- Share: encode all display options; explain that the link depends on catalogue/data availability.

## 8. Accessibility

Target WCAG 2.2 AA.

- Semantic structure, headings, labels, and descriptive link text.
- Keyboard: search, filters, series picker, chart controls, table, and share actions; visible focus.
- Screen reader: chart summary (series, period, units, key observations/trend), data table with proper headers, and accessible chart controls.
- Contrast: text, icons, chart lines/axes; test with contrast tools and color-vision deficiency simulations.
- Touch targets at least 48dp/44px where platform guidance requires; adequate spacing.
- Text scaling/zoom; do not clip critical labels; charts must reflow or provide an alternative.
- Reduced motion; no auto-playing animation; pause/stop decorative motion.
- Not color-only: line style/marker/direct labels.
- Error messages associated with fields/actions; provide recovery.

## 9. Copy and content principles

- Plain language; define acronyms/units on first use.
- Use “ABS” after first mention; link to the source.
- Say “latest available” rather than “current” when data are provisional.
- Show exact coverage: earliest/latest observed periods, frequency, and any breaks.
- Distinguish official data, user-derived indexes, and estimates/forecasts (the app should not forecast).
- Australian English spelling; date/number formats via `Intl` with an Australian locale default; make locale/date format clear if users change it.
- Error copy: what happened, what to do, and whether data are stale. Avoid stack traces.
- Attribution/licence copy must be accurate and reviewed.

## 10. States and edge cases

- No results / zero results / filters too narrow.
- Loading skeleton vs spinner; avoid layout shift.
- API failure/retry/timeout; stale cache; rate limit.
- Series with no observations in selected range.
- Series with different start dates; default to the union of available histories with coverage notes; offer a clearly labelled common-range option.
- Missing periods/gaps/flags/suppression.
- Mixed units/incompatible dimensions; too many series; very large ranges.
- Mobile keyboard obscuring controls; landscape/tablet; text scaling.
- Offline; share link opened before data is ready; deleted/unavailable catalogue item.

## 11. Analytics/feedback (privacy-respecting)

- Measure task success/friction: search usage, zero-results, chart starts, share/download events, errors.
- Avoid collecting personal data; use aggregate, consent/privacy-compliant analytics or none for MVP.
- Provide a “report a data issue” path with context (series, range, screenshot optional) and a support identifier.

## 12. Open product questions

1. Which topics/collections ship first?
2. Is public search/SEO required, and how does that affect the web implementation?
3. Device-local saves vs accounts at launch?
4. How much offline behavior is required?
5. Which export formats (CSV only, image, PDF) are essential?
6. What level of plain-language help/definitions is needed for target users?
7. What does “since records began” mean for users when series have breaks/revisions? Communicate per-series coverage.

## Implementation status — first working increment (2026-12-10)

**Status:** provisional local prototype, not a production or release-approved implementation. **Owner/reviewers:** engineering implementation; product, data, accessibility, security and legal reviewers to be assigned. **Audience:** the discipline(s) named above and contributors evaluating the demo.

The current implementation deliberately narrows the preceding target design: one CPI 2.0.0 quarterly all-groups Australia series, a manually refreshed validated local snapshot and one shared Expo web/native UI. This is not a full metadata-driven catalogue, hosted API, database, scheduler, or evidence of complete ABS historical coverage. The original sections describe the intended architecture and later requirements, not features already delivered. See [the decision log](./open-questions.md) and repository README for the actual implementation, operating commands, tests, limits, and release blockers.

**Alternatives and trade-off:** a database/API/automated worker remains the production direction; the snapshot makes the bounded demo runnable without a paid service, but requires manual refresh, has no server-side query/monitoring or revision history, and can become stale. Direct client calls to ABS were rejected due to availability and platform/network variability. This prototype stores no personal data; no secrets are needed. Treat source strings as untrusted, retain status/notes, do not claim official endorsement, and review API licence/attribution before redistribution.

**Data flow and reliability:** a separate ingestion command requests the pinned official ABS CSV selection, validates rows and coverage, records provenance and replaces the last-good snapshot only after success. A failed refresh leaves it unchanged. Period gaps and null/flagged observations must not be interpolated. Availability before the returned first observation remains unknown. **Rollout/tests:** unit tests for parsing, periods and gaps, web build and real-platform smoke tests are required; report actual results, untested accessibility, native platform and operational work honestly. **Risks/open decisions:** metadata changes, stale snapshots, data quality, chart accessibility, legal review, deployment and automation remain open; consult the decision log before expanding coverage.
