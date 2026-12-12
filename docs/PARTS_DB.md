# Parts database (`data/parts.jsonl`)

A small, text-only database of parts: what's new from the weekly components watch, plus go-to parts to compare them against. It feeds two pages in the app: **Parts database** (`#/db`) and **Learn** (`#/learn`). Find parts shows a "newer parts in this category" banner when the watch has found something for that category.

## Where rows come from

| `o` | Meaning | Written by |
|---|---|---|
| `watch` | Found by the weekly components watch | `claw-research-lab`: `python3 components/_kit/watch.py export --db <this file>` (never edit these by hand; the next export overwrites them) |
| `base` | A go-to part, so new ones have something to compare against | By hand, from the maker's page and a distributor page |
| `design` | A part picked for one of Caleb's designs | By hand |

The export keeps every `base` and `design` row and replaces the `watch` rows. A watch row whose id matches a hand-made row is skipped.

## Row format

One JSON object per line, sorted by `id`, compact separators. Short keys keep the file small (15 parts ≈ 19 KB; one row must stay under 3,000 bytes).

| Key | Holds |
|---|---|
| `id` | `normId(mfr, mpn)`: lowercase, runs of other characters become `-` |
| `mpn`, `mfr` | Part number and maker, as the maker writes them |
| `grp` | mcu, rf, sensor, imu, power, motor-driver, mosfet, fpga-soc, compute, passive, interconnect, other |
| `kind` | chip, module, board, kit |
| `what` | One line on what it is |
| `st` | announced, sampling, orderable, crowdfunding, nrnd, eol, unknown |
| `ann`, `seen`, `chk` | Announced, first seen, last checked (YYYY-MM-DD) |
| `ws` | Optional workstation category id (must exist in the schema registry) |
| `src` | Source URLs (https only). Specs and offers point into this list by index |
| `sp` | `[label, value, lane, src index]`. Lane `f` = maker or seller page, `p` = press, `c` = community (unverified). Values are short source text, never typed from memory |
| `use` | 1 to 3 build ideas. These are suggestions (inference), shown as "not tested" |
| `buy` | Dated offer snapshots, below |
| `q` | Up to 3 quiz items `[question, answer, wrong, wrong]`. The answer must appear in the row's specs, `what`, maker or part number, so the quiz can't teach something the sources don't say |

### Offers (`buy`)

`{v, sku?, p?, cur?, q?, stk?, lt?, at, c?, l, s, note?}`: seller, seller's part code, price, currency, quantity the price is for (absent = a "from" price with no quantity), stock, lead time in weeks, date read, `c: 1` when the page was a stored copy of unknown age, lane, source index.

- A new snapshot is added only when price, currency, quantity or lead time changes; otherwise stock and date are refreshed. That keeps a price history without growing the file every week.
- Prices are never converted between currencies. "Lowest price" compares quantity-1 prices as written.
- Older than 30 days, or a cached copy, shows as **recheck** in the app.
- Missing price, stock or lead time shows as unknown, never as zero.

## Checks

- `npx vitest run src/domain/partsdb` validates the real file (every row, sizes, quiz grounding, workstation categories) plus the query and Learn logic. It runs inside `npm run check`.
- The watch's own `python3 components/_kit/watch.py selftest` checks the export side.

## Learn progress

Kept on the device under `ciw:learn` (streak, XP, learned parts, your build ideas). It is not in the backup file yet.

## Not yet

- Live distributor APIs (Phase 3). Snapshots come from public product pages during the weekly run.
- Learn progress in backup and restore.
- Linking a `design` row to a project's chosen part automatically.
