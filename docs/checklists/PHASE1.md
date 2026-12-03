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
## Task E — DC-DC regulator user journey
