# Status: electronics-workstation

**Updated:** 2026-12-12 · **State:** Active
**One line:** A requirements-first electronics component selection and comparison workstation (frontend and domain model prototype, 0.6.0).

This is the hand-off. Read it first; update it in the same PR as the work (see `CLAUDE.md`, Session protocol). History goes in [`LOG.md`](LOG.md).

## In flight

- Parts database standard fields and 52 hand-checked parts: pull request open, waiting on Caleb's review.

## Next up (ranked)

1. Phase 2B: split hard constraints from preferences; derive MOSFET requirements; conduction-loss and junction-temperature estimate (`docs/checklists/PHASE2.md`).
2. Phase 2C: multi-condition matching (worst case across conditions, interpolate only, tests).
3. Phase 2D: confidence-aware ranking with adjustable weights.
4. Phase 2E: candidate sets saved to a project and re-run later.

## Later / ideas

- Parts database: add the bulk LCSC catalog (yaqwsx jlcparts) as a separate tier once the download site is allowed; recheck prices dated October 2026 (`docs/PARTS_DB.md`).

- Phase 2.5 backend; replace demo seed values with source-verified records (`docs/ROADMAP.md`).

## Waiting on Caleb

- Try the 14.4 V reverse-polarity case in the app (from the CLAW Studio sheet).

## Known issues

- `npm run qa:mobile` hasn't been run on the parts database Table view (needs Playwright Chromium installed).

## Read more

- [`ROADMAP.md`](ROADMAP.md), [`checklists/PHASE2.md`](checklists/PHASE2.md), [`CONTINUATION_PROMPT.md`](CONTINUATION_PROMPT.md).
