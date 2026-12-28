# Work log: electronics-workstation

Newest first. One entry per piece of work, written in the same PR as the work:
what was done, how it was checked, and what's left. Plans live in [`STATUS.md`](STATUS.md).

## 2026-12-28 · Watch parts get their own file

- **Did:** Moved the 18 weekly-watch rows out of `data/parts.jsonl` into a new `data/watch.jsonl`. The app joins the two at build time with a new `combinePartsDbs` (`src/domain/partsdb/parse.ts`, used in `src/data/partsDb.ts`); an id in both files is reported and the hand-made copy wins. Tests now check both files, that each holds only its own kind of row, and a 512 KB limit on the watch file. `docs/PARTS_DB.md` updated. Caleb chose this over raising the 100 KB limit (Dec 28).
- **Verified:** `npm run check` (288 tests, 3 new) and `npm run build` pass; the built bundle contains both a watch row and a go-to row. `parts.jsonl` is now 80,758 bytes, `watch.jsonl` 21,641.
- **Left:** Merge this before the components-watch export change in claw-research-lab (its PR writes `watch.jsonl`). `npm run qa:mobile` not run (no UI change; no Chromium here).

## 2026-12-28 · Parts DB: components watch catch-up

- **Did:** Parts DB: +9 new parts, 0 repriced (components watch, Dec 12 to Dec 28). `data/parts.jsonl` rows from the watch replaced by `watch.py export` from claw-research-lab; go-to rows untouched. New: Synaptics SYN4780, Nordic nRF93M1-LABA and nRF91M1, Seeed XIAO CH32X035, Arduino UNO UWB Shield, Unexpected Maker FeatherS31[D], YoupSpace AstroNav Nano, LILYGO T-CAN485 C5, Efinix TI125F225C-DK.
- **Verified:** `npx vitest run src/domain/partsdb` (56 tests) and `npm run check` (285 tests) pass.
- **Left:** `data/parts.jsonl` reached 102,399 bytes against the 102,400-byte guard in `lcsc.test.ts`; fixed by the entry above (watch rows moved to their own file).

## 2026-12-15 · Everyday parts: transistors, LEDs, switches, passives, boards, modules

- **Did:** Added groups `bjt`, `led` and `switch` with standard fields, and gave `passive` its fields (`types.ts`, `fields.ts`, `query.ts` labels). Added 21 hand-checked base rows: 2 BJTs (PN2222ATA, 2N3904BU), 2 through-hole MOSFETs (2N7000TA, IRLZ44NPBF), 4 white LEDs, 4 switches, 2 Pololu 5 V step-down modules, an MCP1700 LDO, 3 dev boards (ESP32-DevKitC-32E, Pico 2, XIAO ESP32C3), 2 carbon-film resistors and a 100 nF X7R capacitor. Purpose: the CLAW design workshop's new part picker chooses each slot of a build from this file.
- **Verified:** Every value read from DigiKey (or Pololu, Adafruit, Espressif, Raspberry Pi) and the maker's datasheet in this session; stored page copies carry the copy's date, undated copies have `c: 1`. Rows checked with a script against the parser's rules (ids, sorting, standard keys, quiz answers grounded in the row). `npm run check` (285 tests) and `npm run build` pass after `npm ci` (Caleb okayed the install).
- **Left:** 100 kΩ resistor, 6 × AA holder, a 12 mm panel latching button, a US price for the capacitor; a few unknown fields (listed by the parser's warnings).

## 2026-12-12 · Bulk LCSC catalog tier

- **Did:** Added `data/lcsc.jsonl`, a separate compact file of 1,209 JLC assembly parts from the jlcparts catalog (built 2026-12-12): every Basic and Preferred part in the seven standard-field groups plus Extended parts with ≥20,000 in stock (MOSFET 606, power 508, MCU 33, sensor 26, motor driver 20, RF 8, IMU 8). Mapping and parser in `src/domain/partsdb/lcsc.ts` / `lcscMap.ts`, rebuild with `npm run lcsc:import`, shown as an **LCSC catalog** tab on the Parts database page (own 428 KB chunk, loaded on demand). `data/parts.jsonl` unchanged (68 KB).
- **Verified:** `npm run check` (285 tests, 23 new for the tier, including the real file), `npm run build`, `npm run qa:mobile` (new step 9b: tab loads, MOSFET table, Basic filter, LCSC code search, no overflow) all pass. Shards checked against manifest sha256. Cross-check vs LCSC's own descriptions: 7,423/8,428 numeric values appear verbatim; misses are mostly formatting or omissions; 3 MOSFET values disagree inside LCSC's data (listed in `docs/PARTS_DB.md`).
- **Left:** Values are unverified seller data; refresh the snapshot periodically; possible links from Find parts into the tier.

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
