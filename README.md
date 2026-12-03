# Circuit Intelligence Workstation — Foundation Build 0.1.0

A requirements-first electronics component selection and comparison workstation. This is an early frontend/domain-model prototype intended to establish the product direction and data architecture.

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

To type-check and build:

```bash
npm run typecheck
npm run build
npm run preview
```

## Project structure

```text
src/
  components/       Reusable UI components
  data/             Demonstration seed data
  domain/
    types.ts        Canonical component and requirement contracts
    evaluate.ts     Explainable candidate evaluation
    compare.ts      Normalized comparison rows
  App.tsx           Initial workstation experience
  styles.css        Responsive interface styling
docs/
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

## Next build milestone

Do not add large numbers of components yet. First implement category-specific schema definitions and unit-aware requirement evaluation, then persistence and source ingestion. See `docs/ROADMAP.md`.
