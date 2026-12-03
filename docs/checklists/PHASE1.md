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

## Task B — unit-aware values
- [ ] Unit parser and conversion table per dimension (incl. affine temperature, AWG → area, g → m/s², rpm → rad/s).
- [ ] `SpecValue` contract: source display value + canonical value + qualifier + conditions + source link.
- [ ] Reject cross-dimension comparison; tests.

## Task C — requirement evaluation
- [ ] Qualifier selection per comparison semantics (rec range for operation; abs_max only with derating).
- [ ] PASS / FAIL / UNKNOWN / WARNING / NOT_APPLICABLE with rationale; typical-only → WARNING at best.
- [ ] Migrate seed records to schema keys (camelCase → snake_case) via `resolveLegacyCategory`.
- [ ] Boundary, missing-data, conflicting-condition tests.

## Task D — database-ready contracts and migration plan
## Task E — DC-DC regulator user journey
