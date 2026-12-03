# Phase 1 — trustworthy domain model: checklist

Work one task at a time; check in after each.

## Task A — category schema registry ✅ (awaiting review)
- [x] Setup: Vitest test runner, vite-node for scripts, tooling tsconfig.
- [x] Scaffold: `src/domain/schema/` (types, qualifiers, conditions, validate, registry, lock, dictionary) and `src/domain/units/dimensions.ts`.
- [x] Implementation: seven draft schemas: MOSFET, DC-DC converter, MCU, IMU, capacitor, connector, motor.
- [x] Tests: validator mutation tests, registry versioning, lock immutability, built-in schema checks, generated-docs drift check.
- [x] Documentation: `docs/ADDING_A_CATEGORY.md`, generated `docs/schemas/`, README.
- [x] Cleanup: existing UI untouched; build output unchanged.
- [ ] Review: engineer review of each draft schema's parameters, then promote to `active` / `1.0.0`.

## UX pass (0.2.0), done ahead of Task B at the user's request
- [x] Projects (design notebook) with idea → reference-architecture matching, saved on device.
- [x] Reference designs: 6 general architectures with building blocks, decisions, pitfalls, safety, open-source examples.
- [x] Power-rail sizing helper (deterministic, explained) feeding DC-DC requirements.
- [x] Category-first Find parts; requirements scoped per category; Why? breakdown; shortlist; distributor search links.
- [x] Compare: remove part, shared-specs filter, mixed-category warning. Readable spec labels. Hash routing (back button).
- [x] Task C: replace `src/data/legacyAdapter.ts` with schema-driven evaluation (done in 0.3.0; adapter deleted).

## Task B — unit-aware values
- [x] Unit parser and conversion table per dimension (incl. affine temperature, AWG → area, g → m/s², rpm → rad/s). `src/domain/units/`.
- [x] `SpecValue` contract: source display value + canonical value + qualifier + conditions + source link. `src/domain/types.ts`, `src/domain/specs.ts`.
- [x] Reject cross-dimension comparison; tests.
- [x] Requirement fields accept typed units ("500 mA", "3V3", "4k7"); a bare number uses the field's unit; the reading is always echoed.

## Task C — requirement evaluation
- [x] Qualifier selection per comparison semantics (rec range for operation; abs_max only with a 20% margin, else WARNING). `src/domain/evaluate.ts`.
- [x] PASS / FAIL / UNKNOWN / WARNING / NOT_APPLICABLE with rationale; typical-only → WARNING at best.
- [x] Migrate seed records to schema keys (camelCase → snake_case); legacy category names checked via `resolveLegacyCategory`.
- [x] Boundary, missing-data, conflicting-condition tests. Requirement templates per category (`src/domain/requirements.ts`). Saved state v1 → v2 migration.

## Task D — database-ready contracts and migration plan
- [x] Versioned data contracts (`CONTRACT_VERSION` 1.0.0, `ENGINE_VERSION`) and row mappers for schemas, parts, facts, sources, projects, requirements, shortlists, decisions and rule results (`src/domain/contracts/`).
- [x] PostgreSQL schema `db/migrations/0001_initial.sql`, tested against a real in-memory Postgres (PGlite, dev-only): loads the app's data, answers canonical-unit queries, rejects duplicate MPNs, bad qualifiers, two-valued facts, unknown parameter keys, non-http links, and a second current decision.
- [x] Migration plan: `docs/DATA_MIGRATION.md` (entity map, import order, ids, duplicates, versioning, rollback).
- [x] Backup file: Your data page exports everything on the device as one file; import previews counts and warnings, then merges (newer copy wins) or replaces. Same validation as saved state.
- [x] "Choose this part" on each building block: saves the part, a note, and a snapshot of the requirements, verdict and checks; warns when today's evaluation differs.

## Task E — DC-DC regulator user journey
- [x] Inputs in the project's regulator sizing: source, output voltage, continuous + peak current, efficiency target, hottest ambient, heat budget, mounting.
- [x] "Inputs: n of m given" checklist says what is given, assumed (85% efficiency) or skipped, and what each gap costs.
- [x] Candidates evaluated with transparent pass / warning / fail / unknown, including a junction-temperature estimate (T_A + loss × θJA) and heat budget (`src/domain/design/thermal.ts`).
- [x] Add a part from its datasheet: schema-driven form, saved on device, rebuilt through the same validation, marked "entered by you", datasheet link required (`src/domain/userParts.ts`).
- [x] Compare shows values with source confidence and a source link per part.
- [x] Requirement fields: number box + unit button (first tap edits the number).
