# Circuit Intelligence Workstation — Foundation Build 0.6.0

A requirements-first electronics component selection and comparison workstation. This is an early frontend/domain-model prototype intended to establish the product direction and data architecture.

Where things stand and what's next: [`docs/STATUS.md`](docs/STATUS.md). What was done: [`docs/LOG.md`](docs/LOG.md).

## What is included

- React + TypeScript + Vite application.
- Component discovery interface with text and category filtering.
- Starter requirement editor and a transparent, explainable candidate evaluator.
- Side-by-side normalized specification comparison.
- Universal component record model with source provenance, lifecycle, confidence, and data completeness.
- Roadmap view describing the next engineering work.
- Small illustrative seed catalog.

## Important limitations

This is **not** a production component database, live catalog, circuit simulator, or design verification tool.

- Seed values are illustrative and marked unverified. Verify every value against the current manufacturer datasheet.
- No external APIs, web crawlers, distributor feeds, authentication, database server, or background update jobs are connected.
- The current evaluator is a basic demonstration. Its sample requirements are not a validated category-specific selection profile.
- A match score is not a probability of design success or a safety certification.
- It does not currently calculate power loss, thermal rise, stability, SOA, tolerances, derating, or system-level compatibility.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

To type-check, test, and build:

```bash
npm run check          # type-check + unit tests
npm test               # unit tests only (Vitest)
npm run build
npm run preview
npm run schemas:sync   # regenerate docs/schemas/ and the schema lock after editing a schema
```

## Using it

1. **Projects:** describe what you want to build in a sentence. The app matches it to a **reference design** (how that kind
   of product is usually built) and starts a project with its building blocks. Projects are saved on your device.
2. **Building blocks:** each one explains its role, what decides the choice, and common approaches. For power rails, the
   **regulator sizing** helper turns battery/supply, rail voltage, load and peak current, efficiency target, ambient temperature and mounting into requirements, explaining every number, and lists which inputs are still open. Candidates get a junction-temperature estimate when you give an ambient.
3. **What does this part need to do?** For MOSFETs (ESC / motor drive, load switch, reverse-polarity protection) and DC-DC
   converters (step-down, always-on), pick a use case and answer only its questions. The app drafts requirements with the
   reason for each number, lists what it assumed (e.g. 10 V gate drive, 25 % ringing allowance) and adds safety notes. You can
   still edit every requirement. A **Simple / Engineering / Expert** toggle sets how many specs are shown.
4. **Find parts:** opens on the block's category. Parts are checked only against requirements for that category, and each card
   has a **Why?** breakdown (✓ pass / ✗ fail / ? missing data). Add parts to the project shortlist or to Compare.
   Categories without catalog parts link to DigiKey, Mouser, Octopart and LCSC searches.
5. **Add a part from its datasheet:** on Find parts, enter a candidate's key specs and the datasheet link. It is checked like any other part, marked *entered by you*, and saved on your device. Compare shows each value's source.
6. **Choose this part:** on a building block, choose one of its shortlisted parts and say why. The app saves the choice with the requirements and verdict at that moment, and warns later if the part data, requirements or rules have changed since.
7. **Your data:** everything is saved in this browser. Download a backup file to keep it safe or to move work between your phone and computer; importing shows what's in the file first, then merges (the most recently changed copy wins) or replaces.
8. **Reference designs:** browse architectures, design pitfalls, safety notes, and open-source projects to study.

Requirement fields understand units: type "500 mA", "3V3", "4k7" or "-40 to 85 °C". A plain number uses the field's unit, and the app always shows how it read your input. Checks distinguish pass, warning (typical-only values, too little margin below an absolute maximum, different test conditions), fail and unknown (missing data is never a pass).

The catalog holds illustrative sample records plus ten real parts (seven MOSFETs, three TI buck regulators) transcribed from manufacturer datasheets, each with its document revision and page per value. They are labelled **Datasheet · unverified**: not yet reviewed by an engineer, so check the datasheet before relying on a value. Verified data ingestion is Phase 3.

## Live preview (GitHub Pages)

Every push to `main` runs `.github/workflows/deploy-pages.yml`: type-check + tests, `vite build`, then deploy to
https://claws02.github.io/electronics-workstation/. One-time setup: repo **Settings → Pages → Build and deployment →
Source: GitHub Actions**. A failing check never replaces the live site.

### On your phone

The layout adapts below 760 px wide: a hamburger menu opens the navigation drawer, the compare count is always in
the top bar, and component tables become cards. To install it like an app, open the site and choose **Share → Add to
Home Screen** (iOS Safari) or **⋮ → Add to Home screen / Install app** (Android Chrome). It opens full-screen with its own
icon. There is no offline mode, so it always loads the latest deploy (and needs a connection).

Mobile regression check (needs Playwright + Chromium locally): `npm run build && npm run qa:mobile`.

## Project structure

```text
src/
  components/       Reusable UI components
  data/             Demonstration seed data
  domain/
    schema/         Versioned category schema registry (Phase 1 / Task A)
      categories/   One file per category schema (data only)
      __tests__/    Validator, registry, lock, and built-in schema tests
    units/          Dimension / canonical-unit contract
    types.ts        Canonical component and requirement contracts
    contracts/      Database row contracts + mappers (contract 1.0.0)
    design/         Reference designs, sizing, thermal, projects, decisions
    evaluate.ts     Explainable candidate evaluation
    compare.ts      Normalized comparison rows
  App.tsx           Initial workstation experience
  styles.css        Responsive interface styling
db/
  migrations/       PostgreSQL schema (tested with PGlite in Vitest)
scripts/
  sync-schemas.ts   Generates docs/schemas/ and the schema lock
docs/
  ADDING_A_CATEGORY.md  How to add or version a category schema
  DATA_MIGRATION.md     Contracts, PostgreSQL design, device → server import plan
  schemas/          Generated parameter dictionaries (do not edit)
  checklists/       Per-phase task checklists
  ARCHITECTURE.md   System architecture and data design
  DATA_DICTIONARY.md
  ROADMAP.md
  CONTINUATION_PROMPT.md
```

## Foundational product principles

1. Requirements before part numbers.
2. Manufacturer part number and manufacturer identity define a component identity; distributor offers are separate.
3. Preserve original source facts and revisions; normalized values must retain provenance.
4. Missing data is unknown, never a pass.
5. Separate hard constraints from preferences.
6. Evaluate values at comparable operating conditions.
7. Explain every pass, failure, warning, and unknown.
8. Keep engineering rules deterministic and testable; use AI to interpret, retrieve, and explain—not to fabricate specifications.
9. Keep lifecycle, availability, price, and stock time-stamped because they change.
10. Treat every recommendation as a candidate requiring engineering review.

## Category schemas

Seven draft category schemas (MOSFET, DC-DC converter, MCU, IMU, capacitor, connector, motor) define each parameter's key, definition, data type, dimension, canonical unit, allowed qualifiers, conditions, requiredness, disclosure level, and comparison semantics. Browse them in [`docs/schemas/`](docs/schemas/README.md); add or change one with [`docs/ADDING_A_CATEGORY.md`](docs/ADDING_A_CATEGORY.md).

## Next build milestone

Phase 1 tasks B–E are implemented (only the engineer review of the draft schemas remains open). Phase 2 (requirements-first selection, in the app) is in progress: `docs/checklists/PHASE2.md`. The backend that imports device backups through the contracts in `docs/DATA_MIGRATION.md` is Phase 2.5, before Phase 3 ingestion. See `docs/ROADMAP.md`.
