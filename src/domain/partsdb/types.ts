/**
 * Parts DB: a compact, one-line-per-part record of new and go-to parts, with
 * cost and lead-time snapshots. Source of truth is `data/parts.jsonl` plus `data/watch.jsonl` (one JSON
 * object per line, short keys, so the file stays small and diffs stay readable).
 *
 * This is a tracking layer, not the evaluated catalog: specs are kept as source
 * text with a lane label, never normalized into ComponentRecord values.
 * Format reference: docs/PARTS_DB.md.
 */

/** Where a value came from: f = maker's (or seller's) own page or datasheet, p = trade press only, c = community. */
export const LANES = ["f", "p", "c"] as const;
export type Lane = (typeof LANES)[number];

export const PART_STATUSES = ["announced", "sampling", "orderable", "crowdfunding", "nrnd", "eol", "unknown"] as const;
export type PartStatus = (typeof PART_STATUSES)[number];

/** Coarse group used for filtering and the Learn deck. */
export const PART_GROUPS = ["mcu", "rf", "sensor", "imu", "power", "motor-driver", "mosfet", "bjt", "led", "switch", "fpga-soc", "compute", "passive", "interconnect", "other"] as const;
export type PartGroup = (typeof PART_GROUPS)[number];

export const PART_KINDS = ["chip", "module", "board", "kit"] as const;
export type PartKind = (typeof PART_KINDS)[number];

/** Why the row is in the DB: found by the weekly watch, a go-to baseline, or used in a design. */
export const PART_ORIGINS = ["watch", "base", "design"] as const;
export type PartOrigin = (typeof PART_ORIGINS)[number];

/**
 * [label, value as the source states it, lane, index into `src`].
 * Go-to rows use the standard short keys from fields.ts as the label ("vds", "rds"…);
 * watch rows may use a free label.
 */
export type PartSpec = readonly [string, string, Lane, number];

/**
 * One price / stock / lead-time snapshot from one seller.
 * A new snapshot is added only when price or lead time changes; stock and date
 * are refreshed in place otherwise.
 */
export interface PartOffer {
  /** Seller, e.g. "DigiKey", "LCSC", "M5Stack store". */
  v: string;
  sku?: string;
  /** Unit price at quantity `q`. */
  p?: number;
  /** ISO 4217 currency code; required with `p`. */
  cur?: string;
  /** Quantity the price is for. Absent = the seller's "from" price (lowest tier, quantity not shown). */
  q?: number;
  /** More price breaks in the same currency: [quantity, unit price], e.g. [[100, 0.2043]]. */
  br?: readonly (readonly [number, number])[];
  /** Units in stock at `at`. */
  stk?: number;
  /** Manufacturer standard lead time in weeks. */
  lt?: number;
  /** Date the value was read (YYYY-MM-DD). For a cached page copy, the copy's own date. */
  at: string;
  /** 1 = read from a cached copy whose age wasn't shown, so `at` is the read date, not the data date. */
  c?: 1;
  l: Lane;
  /** Index into `src`. */
  s: number;
  note?: string;
}

/** [question, answer, wrong, wrong]. The answer must appear in one of the row's specs or its one-liner. */
export type QuizItem = readonly [string, string, string, string];

export interface PartRow {
  /** maker-part, lowercased, non-alphanumerics → "-". */
  id: string;
  mpn: string;
  mfr: string;
  grp: PartGroup;
  kind: PartKind;
  /** One plain sentence: what it is. */
  what: string;
  st: PartStatus;
  /** Announcement date, when known. */
  ann?: string;
  /** First added to the DB. */
  seen: string;
  /** Last time anything on the row was checked. */
  chk: string;
  o: PartOrigin;
  /** Workstation category schema id this part belongs to, when one exists (e.g. "imu"). */
  ws?: string;
  /** Source URLs; specs and offers point here by index. */
  src: readonly string[];
  /** Index into `src` of the datasheet (or the maker's spec page when no PDF is public). */
  ds?: number;
  sp: readonly PartSpec[];
  /** 1–3 possible uses. Always inference. */
  use: readonly string[];
  buy?: readonly PartOffer[];
  q?: readonly QuizItem[];
}

export interface ParseIssue {
  line: number;
  id?: string;
  message: string;
}

export interface PartsDb {
  rows: PartRow[];
  errors: ParseIssue[];
  warnings: ParseIssue[];
  bytes: number;
}
