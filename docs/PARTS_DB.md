# Parts database (`data/parts.jsonl` + `data/watch.jsonl`)

A small, text-only database of parts: what's new from the weekly components watch, plus go-to parts to compare them against. It feeds two pages in the app: **Parts database** (`#/db`) and **Learn** (`#/learn`). Find parts shows a "newer parts in this category" banner when the watch has found something for that category.

## Where rows come from

| `o` | Meaning | Written by |
|---|---|---|
| `watch` | Found by the weekly components watch. Lives in `data/watch.jsonl` | `claw-research-lab`: `python3 components/_kit/watch.py export --db data/parts.jsonl` writes `data/watch.jsonl` beside it (never edit it by hand; the next export overwrites it) |
| `base` | A go-to part, so new ones have something to compare against | By hand, from the maker's page and a distributor page |
| `design` | A part picked for one of Caleb's designs | By hand |

Two files, one database. `data/parts.jsonl` holds the hand-made rows (`base`, `design`) and stays under 100 KB; `data/watch.jsonl` holds the watch rows and grows every week (the tests stop it at 512 KB, the point to decide whether to prune old watch rows). The app joins them at build time (`combinePartsDbs`); an id in both files is an error and the `parts.jsonl` copy wins.

The export rewrites `data/watch.jsonl` from the watch log and leaves `parts.jsonl` alone, except that it moves any `watch` row it finds there into `watch.jsonl`. A watch part whose id matches a hand-made row is skipped.

## One list for every tool

The `data/` folder on `main` is the only parts list. Nothing else keeps its own parts:

| Tool | How it reads the list |
|---|---|
| This app | Bundles the files at build time, so each merge to `main` puts them on the site |
| CLAW design workshop (part picker) | Downloads the newest `main` at the start of every job that picks parts. If GitHub can't be reached it uses its last good copy and the review page says so |
| "Ask the parts database" page | Holds a copy made when the page is updated, because a claude.ai page can't fetch from other sites. It shows the list's date and warns when the copy is over 14 days old |

`data/list.json` is where the other tools start. It names every file of the list, its format, every part group and the label of every field, so a new file or group reaches them without a change to their code. (On Dec 28 the watch rows moved to their own file; a tool with the old file names built in would have dropped those 18 parts without an error.)

- It is generated from `src/domain/partsdb/list.ts`: run `npm run parts:list` after changing a group, a standard field or the set of files. A test fails until you do, and also if a `data/*.jsonl` file isn't listed or the app doesn't bundle it.
- It holds no counts, dates or hashes, so the weekly watch export doesn't have to touch it.
- Raise `PARTS_LIST_VERSION` only for a change that would break a reader. Readers refuse a version they don't know and keep their last good copy.
- Parts typed into the app from a datasheet (`src/domain/userParts.ts`) stay in that browser and aren't part of the list yet.

## Row format

One JSON object per line, sorted by `id` within each file, compact separators. Short keys keep the files small (about 1.1 KB a part; one row must stay under 3,000 bytes). On Dec 28, 2026: 73 hand-made parts in `parts.jsonl` (about 80 KB) and 18 watch parts in `watch.jsonl` (about 22 KB).

| Key | Holds |
|---|---|
| `id` | `normId(mfr, mpn)`: lowercase, runs of other characters become `-` |
| `mpn`, `mfr` | Part number and maker, as the maker writes them |
| `grp` | mcu, rf, sensor, imu, power, motor-driver, mosfet, bjt, led, switch, fpga-soc, compute, passive, interconnect, other |
| `kind` | chip, module, board, kit |
| `what` | One line on what it is |
| `st` | announced, sampling, orderable, crowdfunding, nrnd, eol, unknown |
| `ann`, `seen`, `chk` | Announced, first seen, last checked (YYYY-MM-DD) |
| `ws` | Optional workstation category id (must exist in the schema registry) |
| `src` | Source URLs (https only). Specs and offers point into this list by index |
| `ds` | Index into `src` of the datasheet. Every `base` row has one |
| `sp` | `[key or label, value, lane, src index]`. `base` and `design` rows use the standard keys below; extra specs may use a plain label. Lane `f` = maker or seller page, `p` = press, `c` = community (unverified). Values are short source text, never typed from memory |
| `use` | 1 to 3 build ideas. These are suggestions (inference), shown as "not tested" |
| `buy` | Dated offer snapshots, below |
| `q` | Up to 3 quiz items `[question, answer, wrong, wrong]`. The answer must appear in the row's specs, `what`, maker or part number, so the quiz can't teach something the sources don't say |

### Standard fields

Every part in a group records the same fields, defined once in `src/domain/partsdb/fields.ts`. All groups also record `pkg` (package) and `temp` (operating temperature). A field the sources don't show is left out and the app shows **Unknown**; `n/a` means the field doesn't apply (for example switching frequency on a linear regulator). Values are copied as the source writes them, units and all.

| Group | Keys |
|---|---|
| mcu | core, clk, flash, ram, vdd, io, conn |
| rf | band, mod, rate, txp, sens, rxi, vdd, iface |
| imu | axes, gfs, afs, gn, an, idd, vdd, iface |
| sensor | meas, range, acc, res, idd, vdd, iface |
| power | topo, vin, vout, iout, fsw, iq |
| motor-driver | mtype, vm, iout, cfg, ctrl |
| mosfet | pol, vds, id, rds, vgsth, qg |
| bjt | pol, vceo, ic, hfe, vcesat, pd |
| led | color, vf, if, lum, angle |
| switch | stype, circ, rating, mount, life |
| passive | ptype, val, tol, rating |

Everyday parts (bjt, led, switch, passive, plus dev boards as `mcu` with `kind: board` and regulator modules as `power` with `kind: module`) were added on Dec 15, 2026 so the CLAW design workshop can pick every part of a build from this file, not only the chips. LED `angle` is the full viewing angle as DigiKey lists it (2θ½). A price in another currency is kept as read, never converted.

Coverage ("N/M fields known" on each card) counts these plus datasheet, price at 1, price at 100 and lead time. The parser warns about unknown standard fields on `base` and `design` rows. The Learn quiz builds extra questions from standard fields, with wrong answers taken from other parts in the same group.

### How a `base` row is checked

1. Find the distributor page by search (never guess a URL). DigiKey's page usually gives status, stock, lead time, price breaks, datasheet link and most standard fields.
2. Fill the rest from the maker's datasheet or product page, and point the spec at that source index.
3. Status: DigiKey "Active" = orderable, "Not For New Designs" = nrnd, "Obsolete" = eol. An obsolete part keeps its specs but may have no offer.
4. When the page was a stored copy, `at` is the date the copy was taken, so older copies show as **recheck**.

### Offers (`buy`)

`{v, sku?, p?, cur?, q?, br?, stk?, lt?, at, c?, l, s, note?}`: seller, seller's part code, price, currency, quantity the price is for (absent = a "from" price with no quantity), price breaks `[[quantity, price], ...]` in the same currency, stock, lead time in weeks, date read, `c: 1` when the page was a stored copy of unknown age, lane, source index.

- **Price at a quantity** (`priceAt`): the largest break at or below that quantity, counting `p`/`q` as a break. "From" prices are ignored. "Price at 100" is shown only when a break above 1 exists.

- A new snapshot is added only when price, currency, quantity or lead time changes; otherwise stock and date are refreshed. That keeps a price history without growing the file every week.
- Prices are never converted between currencies. "Lowest price" compares quantity-1 prices as written.
- Older than 30 days, or a cached copy, shows as **recheck** in the app.
- Missing price, stock or lead time shows as unknown, never as zero.

## Checks

- `npx vitest run src/domain/partsdb` validates the real files (`parts.jsonl` and `watch.jsonl` here, including that each holds only its own kind of row; `lcsc.jsonl` in the LCSC section above) (every row, sizes, quiz grounding, workstation categories, and that every go-to part has standard keys, a datasheet and an offer unless it's end-of-life) plus the query, price and Learn logic. It runs inside `npm run check`.
- The watch's own `python3 components/_kit/watch.py selftest` checks the export side.

## Bulk LCSC tier (`data/lcsc.jsonl`)

A separate, larger file of JLC assembly parts, so `data/parts.jsonl` stays small and hand-checked. Shown on the Parts database page under **LCSC catalog** (`#/db?tier=lcsc`), loaded only when that tab opens.

- **Source:** the [jlcparts](https://yaqwsx.github.io/jlcparts/) catalog (LCSC's parametric data, rebuilt daily by jlcparts). Every shard is checked against the sha256 in its manifest.
- **What's kept:** the seven groups with standard fields (mcu, rf, imu, sensor, power, motor-driver, mosfet), from the LCSC subcategories listed in `LCSC_SOURCES` (`src/domain/partsdb/lcscMap.ts`). Every JLC **Basic** and **Preferred** part, plus **Extended** parts with at least 20,000 in stock (`--min-stock`). Basic and Preferred alone are only about 60 parts in these groups (in the Dec 12, 2026 build: 38 MOSFETs, 17 regulators, 6 MCUs, 1 IMU; none in RF, sensors or motor drivers), so the stock rule gives every group real coverage.
- **Rebuild:** `npm run lcsc:import` (downloads into `.cache/jlcparts`, which is git-ignored; `--offline` reuses it). The script refuses to write a file that doesn't parse.
- **Format:** line 1 is a header (`fmt`, `v`, source, build time `created`, read date `at`, currency, `minStock`, datasheet base URL, column names). Each other line is `[lcsc, mpn, mfr, grp, kind, cls, stk, br, ds, cat, sp]`: LCSC code, part number, maker as LCSC names it, group, chip or module, class `B`/`P`/`E`, stock, price breaks `[[qty, USD], ...]`, datasheet (a JLC file id, a full URL, or empty), LCSC subcategory, and specs keyed by the standard field keys. Sorted by LCSC code, so a rebuild diffs cleanly.
- **Extra keys** beyond the standard list: `drop` (dropout), `sby` (standby current, as LCSC names it: never relabelled as quiescent current), `vgs` (gate-source rating).

### Mapping rules (no guessing)

- Values are jlcparts' SI numbers re-rendered with the unit jlcparts defines for their type (`48 mΩ @ 2.5 V`). A test condition jlcparts doesn't have is dropped; a missing main value leaves the field unknown.
- Types with no unit in jlcparts (acceleration, angular rate, bit counts) are kept only when LCSC's own description shows the same number with its unit (`±16g` → `±16 g`).
- Where the parametric field keeps one end of a range the description gives (`3.6` vs `2V~3.6V`), the description's range is used.
- `n/a` only where the LCSC category rules a field out: switching frequency on linear regulators, gyro fields on accelerometer-only parts.
- Category names fill a field only where they state it: sensor "Measures" (e.g. Temperature Sensors → Temperature), motor type from the motor-driver subcategory, "Linear (LDO)" for linear regulators.
- The standard labels say "max" for on-resistance, gate threshold and gate charge; LCSC's data doesn't say whether a value is typical or maximum. The tab says so.

### Checked

`src/domain/partsdb/__tests__/lcsc.test.ts` tests the rules on attribute definitions copied from the catalog and validates the real file (header, every line, size under 600 KB, order, spot values). Cross-check against LCSC's own description text in the Dec 12, 2026 build: 7,423 of 8,428 numeric values appear there verbatim. Most misses are formatting (`±0.5℃` vs `-0.5 °C ~ 0.5 °C`) or values the description omits. Three MOSFET values disagree with the description inside LCSC's data (AO3422 and AO4882 drain current, FS3415 V_DS); the parametric value is kept.

## Learn progress

Kept on the device under `ciw:learn` (streak, XP, learned parts, your build ideas). It is not in the backup file yet.

## Not yet

- Live distributor APIs (Phase 3). Snapshots come from public product pages during the weekly run.
- Learn progress in backup and restore.
- Linking a `design` row to a project's chosen part automatically.
- Everyday parts still missing for the first workshop job: a 100 kΩ resistor, a 6 × AA holder, a 12 mm panel-mount latching button rated for the load, and a US price for the 100 nF capacitor (only the South Africa store was read).
