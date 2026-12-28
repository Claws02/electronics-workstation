# CLAUDE.md — Circuit Intelligence Workstation

Requirements-first electronics component selection workstation. React + TS + Vite, Phase 1 is TypeScript-only (no backend yet).

## Verify
- `npm run check`: type-check (`tsc -b`) and Vitest. Must pass before any commit.
- `npm run schemas:sync`: run after editing anything in `src/domain/schema/categories/`; commit the lock and `docs/schemas/` with it.
- `npm run build`: production build.
- `npm run qa:mobile` (after build): Playwright smoke test on 320px / iPhone 13 / Pixel 7 + desktop: no overflow, tap targets, drawer, install assets. Run after any UI or CSS change.

## Map
- `src/domain/schema/`: category schema registry (types, validate, registry, lock, dictionary, categories/).
- `src/domain/units/`: dimension → canonical unit contract, unit table, `parseQuantity`/`parseRange`, `formatQuantity`.
- `src/domain/types.ts` (ComponentRecord, SpecValue, Requirement), `specs.ts` (build/validate records from source text), `evaluate.ts` (schema-driven checks), `requirements.ts` (templates, design → requirements), `compare.ts`.
- `src/domain/design/`: reference architectures, idea matching, power-rail sizing + input checklist, thermal estimate, project model (pure, tested).
- `src/domain/design/decisions.ts` (choose a part: requirements + verdict snapshot, drift) and `selection.ts` (`activeRequirements`: sized rail → edited → template).
- `src/domain/contracts/`: DB row contracts + mappers (`CONTRACT_VERSION`, `ENGINE_VERSION`); `db/migrations/*.sql` tested with PGlite in `contracts/__tests__/postgres.test.ts`.
- `src/ui/state/backup.ts`: backup file (export / parse / merge / replace), same validation as `persist.ts`; `APP_VERSION` lives here.
- `src/domain/design/job.ts` (three-way merge, shared with the design workshop through `data/jobcard/cases.json`), `src/ui/state/jobCard.ts` (card file: make / parse / preview / open), `jobCardCode.ts` (one-line text and link form), `projectClean.ts` (project validation shared by saved state, backups and cards). UI: `JobPage.tsx`, `JobCardPanel.tsx`. Format: `docs/JOB_CARD.md`.
- `src/domain/userParts.ts`: parts entered from datasheets (stored as text, rebuilt via `buildRecord`); `src/data/catalog.ts` merges them with the samples.
- `src/data/sampleComponents.ts`: unverified seed records authored as source text (`q("4.5 V", "rec_min")`), resolved at load.
- `src/data/datasheetParts.ts`: real parts transcribed from manufacturer datasheets (revision + "p.N" note per value, confidence unverified). Never add values from memory; P-channel values are magnitudes except the signed V_GS window.
- `src/domain/partsdb/`: compact parts DB (`data/parts.jsonl`, `docs/PARTS_DB.md`); `lcsc.ts` + `lcscMap.ts` = bulk LCSC tier (`data/lcsc.jsonl`, built by `npm run lcsc:import` from jlcparts; regenerate, never hand-edit).
- `src/domain/partsdb/list.ts` → `data/list.json` (`npm run parts:list`): the index the design workshop and the Ask page read the parts list through. Rerun after changing part groups, standard fields or `data/*.jsonl` files.
- `src/domain/intake/presets.ts`: use-case presets (MOSFET, DC-DC) → requirements + input checklist + assumptions; UI in `src/ui/components/IntakeCard.tsx`.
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
- Job card format and merge rules: `docs/JOB_CARD.md` (change it together with the workshop's reader)
- DB contracts, migrations, device → server import: `docs/DATA_MIGRATION.md`

## Don't read
- `docs/schemas/*` (generated; read the source in `categories/`), `data/lcsc.jsonl` (generated, ~420 KB; grep a code instead), `package-lock.json`, `dist/`.

## Session protocol (CLAW repo standard v1)

- **Start:** read `docs/STATUS.md` before anything else. It's the hand-off: state, what's in flight, next up.
- **Finish:** in the same branch/PR as the work, add a dated entry at the top of `docs/LOG.md`
  (did / verified / left) and refresh `docs/STATUS.md` (In flight, Next up, Waiting on Caleb).
  `.claude/hooks/docs-check.sh` stops the session once if code changed and these didn't.
- Long-range plans stay in their own docs (`docs/ROADMAP.md` etc.); STATUS links to them, it doesn't copy them.
- Dated one-off reports (audits, reviews) go in `docs/archive/` once they're acted on.
