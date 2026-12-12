# Work log: electronics-workstation

Newest first. One entry per piece of work, written in the same PR as the work:
what was done, how it was checked, and what's left. Plans live in [`STATUS.md`](STATUS.md).

## 2026-12-12 · Standard fields and 52 hand-checked parts

- **Did:** Added a standard field list per group (`fields.ts`), datasheet index `ds`, price breaks `br`, `priceAt`, coverage counts, a Table view per group, Unknown shown for missing fields, and quiz questions built from standard fields. Replaced the go-to rows with 52 parts hand-checked against DigiKey (or LCSC) and the maker's datasheet or page: 11 MCUs, 7 radios, 6 IMUs, 8 sensors, 9 power, 5 MOSFETs, 6 motor drivers. 97% of standard fields are known.
- **Verified:** `npm run check` (262 tests) and `npm run build` pass. Every value was read from a page in this session; DigiKey pages that were stored copies carry the copy's date. `npm run qa:mobile` not run: installing Playwright Chromium needs Caleb's yes.
- **Left:** Bulk LCSC catalog once its download site is allowed; recheck the October-dated prices; qa:mobile on the new table view.

## 2026-12-12 · Adopt the CLAW repo standard

- **Did:** Added `docs/STATUS.md` (this repo's hand-off), `docs/LOG.md`, the session protocol in `CLAUDE.md` and the `.claude/hooks/docs-check.sh` Stop hook, which stops a session once if it changed files but not these two docs.
- **Verified:** The hook was run against a scratch repo: clean tree passes, a code change without docs is stopped with the message, the second stop is let through, work plus docs passes. Links in moved files were checked with grep.
- **Left:** See STATUS Next up.

## Before this log

Last change: Dec 3, 2026 (PR #8, Phase 2A guided intake presets, 0.6.0). Earlier history is in git log.
