# CLAUDE.md — Circuit Intelligence Workstation

Requirements-first electronics component selection workstation. React + TS + Vite, Phase 1 is TypeScript-only (no backend yet).

## Verify
- `npm run check`: type-check (`tsc -b`) and Vitest. Must pass before any commit.
- `npm run schemas:sync`: run after editing anything in `src/domain/schema/categories/`; commit the lock and `docs/schemas/` with it.
- `npm run build`: production build.
- `npm run qa:mobile` (after build): Playwright smoke test on 320px / iPhone 13 / Pixel 7 + desktop: no overflow, tap targets, drawer, install assets. Run after any UI or CSS change.

## Map
- `src/domain/schema/`: category schema registry (types, validate, registry, lock, dictionary, categories/).
- `src/domain/units/dimensions.ts`: dimension → canonical unit contract.
- `src/domain/{types,evaluate,compare}.ts`: starter record model and evaluator (to be migrated onto schemas in Task C).
- `src/domain/design/`: reference architectures, idea matching, power-rail sizing, project model (pure, tested).
- `src/data/legacyAdapter.ts`: TEMPORARY bridge from new requirements to the starter seed keys; delete in Task C.
- `src/App.tsx` (shell, drawer, routing) + `src/ui/` (hash routes, persisted state, pages, components). UI only: no engineering logic in React components.

## Rules
- Missing data is UNKNOWN, never PASS. Absolute maximums are not design targets.
- Parameter keys are snake_case quantities; qualifiers (min/typ/max/rec_*/abs_*/rated/nominal) go on values.
- Published (non-draft) schema versions are immutable: add a new version instead.
- Seed data is illustrative and must stay labelled unverified.
- Don't jump ahead to live API / distributor integrations (Phase 3). Plain outbound search links are fine.
- Reference architectures are general patterns: never present them as verified designs, and add safety notes for mains, LiPo, high current.

## Task → doc
- Current milestone/checklist: `docs/checklists/PHASE1.md`
- Add/change a category: `docs/ADDING_A_CATEGORY.md`
- Product brief and guardrails: `docs/CONTINUATION_PROMPT.md` (long; read sections as needed)
- Architecture/data model: `docs/ARCHITECTURE.md`

## Don't read
- `docs/schemas/*` (generated; read the source in `categories/`), `package-lock.json`, `dist/`.
