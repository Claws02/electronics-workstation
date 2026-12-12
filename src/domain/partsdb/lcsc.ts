import { NOT_APPLICABLE, standardFields } from "./fields";
import type { ParseIssue, PartGroup, PartKind } from "./types";

/**
 * The bulk LCSC catalog tier (`data/lcsc.jsonl`): JLC assembly parts in the seven
 * groups that have standard fields, built from the jlcparts catalog by
 * `npm run lcsc:import`. It is kept apart from `data/parts.jsonl`, which stays a
 * small, hand-checked file.
 *
 * Line 1 is a header object; every other line is one part as a positional array
 * (see LCSC_COLUMNS), so 1,000+ parts stay a few hundred KB.
 * Values are the seller's parametric data re-rendered with units, never typed by
 * hand. A field the catalog doesn't give is simply absent (shown as Unknown).
 */

export const LCSC_FORMAT = "ciw-lcsc";
export const LCSC_VERSION = 1;

/** The groups this tier covers: the ones with a standard field list. */
export const LCSC_GROUPS = ["mcu", "rf", "imu", "sensor", "power", "motor-driver", "mosfet"] as const satisfies readonly PartGroup[];
export type LcscGroup = (typeof LCSC_GROUPS)[number];

/** JLC catalog class: Basic, Preferred (Extended without the setup fee), Extended. */
export const LCSC_CLASSES = ["B", "P", "E"] as const;
export type LcscClass = (typeof LCSC_CLASSES)[number];
export const CLASS_LABEL: Record<LcscClass, string> = { B: "Basic", P: "Preferred", E: "Extended" };

/**
 * Specs the catalog gives that the standard list doesn't have but that matter
 * when choosing: kept under these keys, labelled as the catalog names them.
 */
export const LCSC_EXTRA_FIELDS: Readonly<Record<string, string>> = {
  drop: "Dropout voltage",
  sby: "Standby current (as LCSC lists it)",
  vgs: "Gate-source voltage rating"
};

export interface LcscHeader {
  fmt: typeof LCSC_FORMAT;
  v: typeof LCSC_VERSION;
  /** Where the catalog came from (the jlcparts site). */
  from: string;
  /** When jlcparts built the catalog (ISO time from its manifest). */
  created: string;
  /** Date stock and prices were read (YYYY-MM-DD). */
  at: string;
  /** Currency of every price. */
  cur: string;
  /** Extended parts are kept only with at least this many in stock. */
  minStock: number;
  /** Prefix a short datasheet id is appended to. */
  dsBase: string;
  /** Column order of each part line. */
  cols: readonly string[];
}

export const LCSC_COLUMNS = ["lcsc", "mpn", "mfr", "grp", "kind", "cls", "stk", "br", "ds", "cat", "sp"] as const;

export interface LcscPart {
  /** LCSC part code, e.g. "C20917". */
  lcsc: string;
  mpn: string;
  /** Maker as LCSC names it (often abbreviated). */
  mfr: string;
  grp: LcscGroup;
  kind: PartKind;
  cls: LcscClass;
  /** Units in stock when the catalog was built. */
  stk: number;
  /** Price breaks [quantity, unit price], ascending quantity, in the header currency. */
  br: readonly (readonly [number, number])[];
  /** Datasheet: a short id (appended to the header's dsBase) or a full https URL; "" when none. */
  ds: string;
  /** LCSC subcategory the part is listed under. */
  cat: string;
  /** Standard field key (or LCSC_EXTRA_FIELDS key) → value with units. */
  sp: Readonly<Record<string, string>>;
}

export interface LcscCatalog {
  header?: LcscHeader;
  parts: LcscPart[];
  errors: ParseIssue[];
  bytes: number;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const has = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
const str = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

export function isLcscKey(grp: LcscGroup, key: string): boolean {
  return key in LCSC_EXTRA_FIELDS || standardFields(grp).some((f) => f.k === key);
}

function validateHeader(h: unknown): string[] {
  if (!h || typeof h !== "object" || Array.isArray(h)) return ["header must be an object"];
  const x = h as Record<string, unknown>;
  const e: string[] = [];
  if (x.fmt !== LCSC_FORMAT) e.push(`header fmt must be "${LCSC_FORMAT}"`);
  if (x.v !== LCSC_VERSION) e.push(`header v must be ${LCSC_VERSION}`);
  if (!(typeof x.from === "string" && x.from.startsWith("https://"))) e.push("header from must be an https URL");
  if (!str(x.created)) e.push("header created missing");
  if (!(typeof x.at === "string" && DATE.test(x.at))) e.push("header at must be YYYY-MM-DD");
  if (!(typeof x.cur === "string" && /^[A-Z]{3}$/.test(x.cur))) e.push("header cur must be a currency code");
  if (!(Number.isInteger(x.minStock) && (x.minStock as number) >= 0)) e.push("header minStock must be a whole number");
  if (!(typeof x.dsBase === "string" && x.dsBase.startsWith("https://"))) e.push("header dsBase must be an https URL");
  if (JSON.stringify(x.cols) !== JSON.stringify(LCSC_COLUMNS)) e.push(`header cols must be ${LCSC_COLUMNS.join(",")}`);
  return e;
}

/** Validate one decoded part line against the header. Empty list = usable. */
export function validateLcscLine(a: unknown, header: LcscHeader): string[] {
  if (!Array.isArray(a) || a.length !== LCSC_COLUMNS.length) return [`must be an array of ${LCSC_COLUMNS.length} columns`];
  const [lcsc, mpn, mfr, grp, kind, cls, stk, br, ds, cat, sp] = a as unknown[];
  const e: string[] = [];
  if (!(typeof lcsc === "string" && /^C\d+$/.test(lcsc))) e.push("lcsc must look like C12345");
  if (!str(mpn)) e.push("mpn missing");
  if (!str(mfr)) e.push("mfr missing");
  if (!has(LCSC_GROUPS, grp)) e.push(`grp must be one of ${LCSC_GROUPS.join(", ")}`);
  if (kind !== "chip" && kind !== "module") e.push("kind must be chip or module");
  if (!has(LCSC_CLASSES, cls)) e.push("cls must be B, P or E");
  if (!(Number.isInteger(stk) && (stk as number) >= 0)) e.push("stk must be a whole number");
  else if (cls === "E" && (stk as number) < header.minStock) e.push(`Extended part with ${String(stk)} in stock is below the ${header.minStock} threshold`);
  if (!Array.isArray(br) || !br.every((b, i) => Array.isArray(b) && b.length === 2 && Number.isInteger(b[0]) && b[0] > 0 && typeof b[1] === "number" && b[1] > 0 && (i === 0 || b[0] > (br[i - 1] as number[])[0]))) e.push("br must be [[quantity, price], ...] with rising quantities");
  if (typeof ds !== "string" || (ds !== "" && !/^\d+$/.test(ds) && !ds.startsWith("https://"))) e.push("ds must be an id, an https URL or empty");
  if (!str(cat)) e.push("cat missing");
  if (!sp || typeof sp !== "object" || Array.isArray(sp)) e.push("sp must be an object");
  else if (has(LCSC_GROUPS, grp)) {
    for (const [k, v] of Object.entries(sp as Record<string, unknown>)) {
      if (!isLcscKey(grp, k)) e.push(`sp key "${k}" isn't a standard field of ${grp}`);
      if (!str(v)) e.push(`sp.${k} must be non-empty text`);
      else if (/NaN|undefined|null/.test(v)) e.push(`sp.${k} holds a placeholder ("${v}")`);
    }
  }
  return e;
}

export function parseLcscCatalog(text: string): LcscCatalog {
  const parts: LcscPart[] = [];
  const errors: ParseIssue[] = [];
  const bytes = new TextEncoder().encode(text).length;
  const lines = text.split("\n");
  let header: LcscHeader | undefined;
  try {
    const h = JSON.parse(lines[0] ?? "");
    const he = validateHeader(h);
    if (he.length) he.forEach((message) => errors.push({ line: 1, message }));
    else header = h as LcscHeader;
  } catch {
    errors.push({ line: 1, message: "header is not valid JSON" });
  }
  if (!header) return { parts, errors, bytes };
  const seen = new Set<string>();
  for (let i = 1; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) continue;
    let a: unknown;
    try { a = JSON.parse(raw); } catch { errors.push({ line: i + 1, message: "not valid JSON" }); continue; }
    const problems = validateLcscLine(a, header);
    const id = Array.isArray(a) && typeof a[0] === "string" ? a[0] : undefined;
    if (problems.length) { problems.forEach((message) => errors.push({ line: i + 1, id, message })); continue; }
    const [lcsc, mpn, mfr, grp, kind, cls, stk, br, ds, cat, sp] = a as [string, string, string, LcscGroup, PartKind, LcscClass, number, [number, number][], string, string, Record<string, string>];
    if (seen.has(lcsc)) { errors.push({ line: i + 1, id: lcsc, message: "duplicate LCSC code" }); continue; }
    seen.add(lcsc);
    parts.push({ lcsc, mpn, mfr, grp, kind, cls, stk, br, ds, cat, sp });
  }
  return { header, parts, errors, bytes };
}

/* ---------- reading a part ---------- */

export function lcscFieldValue(p: LcscPart, key: string): string | undefined {
  return p.sp[key];
}

export function lcscFieldLabel(key: string, grp: LcscGroup): string {
  return standardFields(grp).find((f) => f.k === key)?.label ?? LCSC_EXTRA_FIELDS[key] ?? key;
}

/** The LCSC product page for a part code. */
export function lcscProductUrl(p: Pick<LcscPart, "lcsc">): string {
  return `https://www.lcsc.com/product-detail/${p.lcsc}.html`;
}

export function lcscDatasheetUrl(p: LcscPart, header: Pick<LcscHeader, "dsBase">): string | undefined {
  if (!p.ds) return undefined;
  return p.ds.startsWith("https://") ? p.ds : header.dsBase + p.ds;
}

/** Unit price when buying `qty`: the largest break at or below it. Undefined below the first break. */
export function lcscPriceAt(p: LcscPart, qty: number): { price: number; atQty: number } | undefined {
  const best = p.br.filter((b) => b[0] <= qty).sort((a, b) => b[0] - a[0])[0];
  return best ? { price: best[1], atQty: best[0] } : undefined;
}

/** Standard fields known for this part (n/a counts as known: the field doesn't apply). */
export function lcscCoverage(p: LcscPart): { known: number; total: number; missing: string[] } {
  const fields = standardFields(p.grp);
  const missing = fields.filter((f) => p.sp[f.k] === undefined).map((f) => f.label);
  return { known: fields.length - missing.length, total: fields.length, missing };
}

export const isNotApplicable = (v: string | undefined) => v === NOT_APPLICABLE;

/* ---------- filtering and sorting ---------- */

export interface LcscFilter {
  text?: string;
  grp?: LcscGroup;
  /** Show only these classes; empty or undefined = all. */
  cls?: readonly LcscClass[];
}

export function filterLcsc(parts: readonly LcscPart[], f: LcscFilter): LcscPart[] {
  const words = (f.text ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  return parts.filter((p) => {
    if (f.grp && p.grp !== f.grp) return false;
    if (f.cls?.length && !f.cls.includes(p.cls)) return false;
    if (!words.length) return true;
    const hay = [p.lcsc, p.mpn, p.mfr, p.cat, ...Object.values(p.sp)].join(" ").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export type LcscSort = "class" | "stock" | "price";

/**
 * "class": Basic, then Preferred, then Extended, most stock first within each.
 * "price": lowest quantity-1 price first; parts without one go last.
 */
export function sortLcsc(parts: readonly LcscPart[], key: LcscSort): LcscPart[] {
  const rank = (p: LcscPart) => LCSC_CLASSES.indexOf(p.cls);
  const byStock = (a: LcscPart, b: LcscPart) => b.stk - a.stk || a.lcsc.localeCompare(b.lcsc);
  const out = [...parts];
  if (key === "stock") return out.sort(byStock);
  if (key === "class") return out.sort((a, b) => rank(a) - rank(b) || byStock(a, b));
  return out.sort((a, b) => {
    const pa = lcscPriceAt(a, 1)?.price, pb = lcscPriceAt(b, 1)?.price;
    if (pa === undefined && pb === undefined) return byStock(a, b);
    if (pa === undefined) return 1;
    if (pb === undefined) return -1;
    return pa - pb || byStock(a, b);
  });
}
