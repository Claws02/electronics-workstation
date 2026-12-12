# Status: electronics-workstation

**Updated:** 2026-12-12 · **State:** Active
**One line:** A requirements-first electronics component selection and comparison workstation (frontend and domain model prototype, 0.6.0).

This is the hand-off. Read it first; update it in the same PR as the work (see `CLAUDE.md`, Session protocol). History goes in [`LOG.md`](LOG.md).

## In flight

- Bulk LCSC catalog tier (`data/lcsc.jsonl`, 1,209 parts): pull request open, waiting on Caleb's review. Not merged.

## Next up (ranked)

1. Phase 2B: split hard constraints from preferences; derive MOSFET requirements; conduction-loss and junction-temperature estimate (`docs/checklists/PHASE2.md`).
2. Phase 2C: multi-condition matching (worst case across conditions, interpolate only, tests).
3. Phase 2D: confidence-aware ranking with adjustable weights.
4. Phase 2E: candidate sets saved to a project and re-run later.

## Later / ideas

- Parts database: recheck prices dated October 2026 (`docs/PARTS_DB.md`).
- LCSC tier: rerun `npm run lcsc:import` now and then (stock and prices are a Dec 12, 2026 snapshot); maybe a "Find parts" link into the LCSC table for the matching group; maybe flag values where LCSC's parametric data and description disagree.

- Phase 2.5 backend; replace demo seed values with source-verified records (`docs/ROADMAP.md`).

## Waiting on Caleb

- Review the LCSC catalog PR. Decision made: Basic + Preferred plus Extended with at least 20,000 in stock (Basic + Preferred alone is only ~60 parts in these groups).

- Try the 14.4 V reverse-polarity case in the app (from the CLAW Studio sheet).

## Known issues

- LCSC values are the seller's data, unverified; standard labels say "max" where LCSC doesn't say typical or max (noted on the tab).

## Read more

- [`ROADMAP.md`](ROADMAP.md), [`checklists/PHASE2.md`](checklists/PHASE2.md), [`CONTINUATION_PROMPT.md`](CONTINUATION_PROMPT.md).
