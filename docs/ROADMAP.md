# Development roadmap

## Phase 0 — foundation prototype
- [x] Establish product direction and UI navigation.
- [x] Define initial universal component and source contracts.
- [x] Demonstrate discovery, basic requirement evaluation, and comparison.
- [x] Document limitations and architecture.
- [ ] Replace demo seed values with source-verified records.

## Phase 1 — trustworthy domain model
Done in 0.3.0–0.5.0 (see `docs/checklists/PHASE1.md`); the engineer review of the 7 draft schemas is still open.
- [x] Define category schema registry and schema versioning. (Task A; 7 draft schemas awaiting review)
- [x] Add typed parameter definitions and unit dimensions. (Tasks A, B)
- [x] Add min / typ / max / absolute-max / recommended operating qualifiers. (Tasks B, C)
- [x] Add test conditions and temperature on values. (Task B) Source page/table references move to Phase 3 (datasheet extraction).
- [x] Add lifecycle event and distributor-offer entities. (Task D: tables in the PostgreSQL schema)
- [x] Add database migrations; tested against PostgreSQL (PGlite). (Task D) Server persistence is Phase 2.5.
- [x] Add automated unit tests for unit conversion and comparison semantics.

## Phase 2 — requirements-first selection (current; `docs/checklists/PHASE2.md`)
- [ ] Create guided category/use-case intake.
- [ ] Support mandatory constraints, preferences, and derived requirements.
- [ ] Build category-specific selection templates.
- [ ] Add multi-condition range matching.
- [ ] Explain why every candidate passes, fails, or remains unknown.
- [ ] Add data completeness and confidence-aware ranking.
- [ ] Save candidate sets and engineering decision snapshots.

## Phase 2.5 — backend foundation
- [ ] Python + FastAPI service and PostgreSQL using `db/migrations/`.
- [ ] Import device backups through the contracts (`docs/DATA_MIGRATION.md`), dry run first.
- [ ] Server-side home for provider API keys (needed by Phase 3; never in the app).

## Phase 3 — source ingestion
- [ ] Select initial manufacturer and distributor sources.
- [ ] Review each API's license, attribution, rate, and redistribution terms.
- [ ] Implement connectors behind a common provider interface.
- [ ] Preserve raw source payloads and document checksums.
- [ ] Parse datasheet tables with source page references.
- [ ] Add duplicate MPN and manufacturer entity resolution.
- [ ] Add human review queue for uncertain extracted facts.
- [ ] Schedule refreshes and detect changed specifications / lifecycle events.

## Phase 4 — engineering rule packs
- [ ] Power conversion and power budget.
- [ ] MOSFET / gate-driver / motor-controller selection.
- [ ] Battery and charging system checks.
- [ ] MCU logic-level and peripheral compatibility.
- [ ] Sensor interface, bandwidth, noise, and sampling checks.
- [ ] Connector current, voltage, mating, and derating checks.
- [ ] Thermal network and derating.
- [ ] Protection coordination and fault conditions.
- [ ] RF, impedance, antenna, and layout constraints.
- [ ] Mechanical and environmental integration.
- [ ] Regression test fixtures and rule versioning.

## Phase 5 — project workflow
- [ ] Project-level requirements and assumptions.
- [ ] Candidate shortlist and comparison snapshots.
- [ ] BOM, cost rollup, approved alternates, and sourcing risk.
- [ ] Export CSV / XLSX / PDF.
- [ ] Revision history and change impact reports.
- [ ] Links to EDA / CAD tools where feasible.

## Phase 6 — intelligence and research
- [ ] Manufacturer announcements, PCNs, EOL and last-time-buy alerts.
- [ ] Research-paper and patent monitoring.
- [ ] Evidence-based technology trend summaries.
- [ ] Forecast confidence, time horizon, and uncertainty.
- [ ] User watchlists for categories, manufacturers, and parts.

## Phase 7 — commercialization readiness
- [ ] Authentication and account recovery.
- [ ] Tenant isolation and role-based access.
- [ ] Billing, plans, quotas, and usage tracking.
- [ ] API keys and developer documentation.
- [ ] Provider data licensing and redistribution review.
- [ ] Security review, backups, monitoring, and incident response.
- [ ] Terms, privacy, data retention, and export / deletion controls.

## Recommended first real milestone

Build the category schema registry and unit-aware comparison engine before connecting live APIs. Otherwise, the project risks collecting a large amount of inconsistent data that cannot be compared reliably.
