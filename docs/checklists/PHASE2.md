# Phase 2 — requirements-first selection: checklist

Decisions (agreed 2026-12-03):
- Phase 2 stays in the browser app. The backend (FastAPI + PostgreSQL, backup import) is **Phase 2.5**, before Phase 3 ingestion.
- **MOSFET** is the showcase category for the new features; DC-DC keeps working throughout.
- Add about **10 real parts** transcribed from manufacturer datasheets: labelled *unverified*, datasheet link on each, every value traceable to a datasheet table. Never typed in from memory. Needs the manufacturer sites allowed in the cloud environment's network settings.
- **One PR per task**, check in after each.

Every task: setup → scaffold → implementation → tests → docs → cleanup; `npm run check`, `build`, `qa:mobile`; screenshots reviewed.

## 2A — guided intake (use-case presets)
- [ ] "What does this part need to do?" presets per category, starting with MOSFET (ESC / motor-drive low side, load switch, reverse-polarity protection) and DC-DC. Each preset drafts requirements with a rationale.
- [ ] Ask only for the required inputs that change the result (e.g. bus voltage, current, gate-drive voltage); show what is assumed.
- [ ] Simple / Engineering / Expert view toggle, driven by each parameter's schema `level`.
- [ ] Real-part dataset, first batch: MOSFETs (30–100 V N-channel, a P-channel load switch) plus 2–3 regulators, entered through `buildRecord` from source text with datasheet revision and page.

## 2B — preferences and derived requirements
- [ ] Split hard constraints (pass/fail) from preferences (rank only: lower R_DS(on), lower Q_g, smaller package). Preferences never disqualify a part.
- [ ] Derive MOSFET requirements from a project's motor-drive block: V_DS from max battery voltage plus ringing margin, I_D from motor current, V_GS(th)/R_DS(on) at the actual gate-drive voltage.
- [ ] Conduction-loss and junction-temperature estimate (I² × R_DS(on) at the hot junction temperature, × θ), same honesty rules as the regulator thermal check.

## 2C — multi-condition matching
- [ ] When a part lists values at several conditions (R_DS(on) at 25 °C and 125 °C; at V_GS 4.5 V and 10 V), use the worst case across the design's whole temperature window.
- [ ] Interpolate only between two listed points of the same qualifier; never extrapolate (WARNING or UNKNOWN, with a note).
- [ ] Tests at boundaries, single-point data, and conflicting values.

## 2D — confidence-aware ranking with adjustable weights
- [ ] Ranking uses verdict, then preferences, then completeness and data confidence (unverified data never outranks verified data at equal fit; it is shown, not hidden).
- [ ] User-adjustable weights per requirement/preference; the score breakdown is visible.
- [ ] Every check carries a rule ID, version, severity, inputs and rationale (groundwork for Phase 4 rule packs; `ENGINE_VERSION` bumps when semantics change).

## 2E — candidate sets
- [ ] Save a candidate set to a project: compared parts + requirements + per-check results + rule versions, reproducible later.
- [ ] Re-run a saved set against today's data and show what changed (reuse decision drift).
- [ ] Included in the backup file and the database contracts (contract minor version bump + migration `0002`).
