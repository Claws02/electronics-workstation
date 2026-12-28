import { standardFields } from "./fields";
import { LANES, PART_GROUPS, PART_KINDS, PART_ORIGINS, PART_STATUSES, type ParseIssue, type PartRow, type PartsDb } from "./types";

/** Largest a single row may be before the check fails. Keeps the DB small on purpose. */
export const MAX_ROW_BYTES = 3000;
/** Price or lead time older than this is shown as stale. */
export const STALE_DAYS = 30;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CUR = /^[A-Z]{3}$/;

export function normId(maker: string, part: string): string {
  return `${maker}-${part}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const has = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);
const str = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isDate = (v: unknown): v is string => typeof v === "string" && DATE.test(v) && !Number.isNaN(Date.parse(v));

/** Text a quiz answer may be grounded in: specs, the one-liner, maker and part number. */
function groundText(r: PartRow): string {
  return [r.what, r.mfr, r.mpn, ...r.sp.map((s) => `${s[0]} ${s[1]}`)].join(" │ ").toLowerCase();
}

/**
 * Validate one decoded row. Returns problems; an empty list means the row is usable.
 * `knownCategory` checks `ws` against the workstation's schema registry when given.
 */
export function validateRow(r: unknown, knownCategory?: (id: string) => boolean): string[] {
  const e: string[] = [];
  if (!r || typeof r !== "object" || Array.isArray(r)) return ["not an object"];
  const row = r as Record<string, unknown>;
  for (const k of ["id", "mpn", "mfr", "what", "seen", "chk"]) if (!str(row[k])) e.push(`${k} missing`);
  if (e.length) return e;
  const p = row as unknown as PartRow;
  if (p.id !== normId(p.mfr, p.mpn)) e.push(`id should be ${normId(p.mfr, p.mpn)}`);
  if (!has(PART_GROUPS, p.grp)) e.push(`grp must be one of ${PART_GROUPS.join(", ")}`);
  if (!has(PART_KINDS, p.kind)) e.push(`kind must be one of ${PART_KINDS.join(", ")}`);
  if (!has(PART_STATUSES, p.st)) e.push(`st must be one of ${PART_STATUSES.join(", ")}`);
  if (!has(PART_ORIGINS, p.o)) e.push(`o must be one of ${PART_ORIGINS.join(", ")}`);
  for (const k of ["seen", "chk"] as const) if (!isDate(p[k])) e.push(`${k} must be YYYY-MM-DD`);
  if (p.ann !== undefined && !isDate(p.ann)) e.push("ann must be YYYY-MM-DD");
  if (p.ws !== undefined && (!str(p.ws) || (knownCategory && !knownCategory(p.ws)))) e.push(`ws "${String(p.ws)}" is not a workstation category`);

  const src = Array.isArray(p.src) ? p.src : [];
  if (!src.length) e.push("src must list at least one URL");
  src.forEach((u, i) => { if (typeof u !== "string" || !u.startsWith("https://")) e.push(`src[${i}] must be an https URL`); });
  const srcOk = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < src.length;
  if (p.ds !== undefined && !srcOk(p.ds)) e.push("ds must index src");

  if (!Array.isArray(p.sp) || p.sp.length < 2) e.push("sp needs at least 2 specs");
  else p.sp.forEach((s, i) => {
    if (!Array.isArray(s) || s.length !== 4 || !str(s[0]) || !str(s[1]) || !has(LANES, s[2]) || !srcOk(s[3])) e.push(`sp[${i}] must be [label, value, f|p|c, src index]`);
  });

  if (!Array.isArray(p.use) || p.use.length < 1 || p.use.length > 3 || !p.use.every(str)) e.push("use needs 1-3 non-empty strings");

  if (p.buy !== undefined) {
    if (!Array.isArray(p.buy)) e.push("buy must be a list");
    else p.buy.forEach((o, i) => {
      const at = `buy[${i}]`;
      if (!o || typeof o !== "object") { e.push(`${at} must be an object`); return; }
      if (!str(o.v)) e.push(`${at}.v (seller) missing`);
      if (o.p !== undefined && !(typeof o.p === "number" && o.p > 0)) e.push(`${at}.p must be a positive number`);
      if (o.p !== undefined && !(typeof o.cur === "string" && CUR.test(o.cur))) e.push(`${at}.cur must be a 3-letter currency code`);
      if (o.q !== undefined && !(Number.isInteger(o.q) && o.q > 0)) e.push(`${at}.q must be a positive integer`);
      if (o.br !== undefined) {
        if (!Array.isArray(o.br) || !o.br.every((b: unknown) => Array.isArray(b) && b.length === 2 && Number.isInteger(b[0]) && b[0] > 0 && typeof b[1] === "number" && b[1] > 0)) e.push(`${at}.br must be [[quantity, price], ...]`);
        else if (!(typeof o.cur === "string" && CUR.test(o.cur))) e.push(`${at}.br needs cur`);
      }
      if (o.stk !== undefined && !(Number.isInteger(o.stk) && o.stk >= 0)) e.push(`${at}.stk must be a whole number`);
      if (o.lt !== undefined && !(typeof o.lt === "number" && o.lt >= 0)) e.push(`${at}.lt must be weeks (number)`);
      if (o.p === undefined && o.lt === undefined && o.stk === undefined) e.push(`${at} has no price, lead time or stock`);
      if (!isDate(o.at)) e.push(`${at}.at must be YYYY-MM-DD`);
      if (o.c !== undefined && o.c !== 1) e.push(`${at}.c must be 1 when present`);
      if (!has(LANES, o.l)) e.push(`${at}.l must be f, p or c`);
      if (!srcOk(o.s)) e.push(`${at}.s must index src`);
    });
  }

  if (p.q !== undefined) {
    if (!Array.isArray(p.q) || p.q.length > 3) e.push("q holds at most 3 quiz items");
    else {
      const ground = Array.isArray(p.sp) ? groundText(p) : "";
      p.q.forEach((item, i) => {
        if (!Array.isArray(item) || item.length !== 4 || !item.every(str)) { e.push(`q[${i}] must be [question, answer, wrong, wrong]`); return; }
        const [, a, w1, w2] = item;
        if (new Set([a, w1, w2].map((x) => x.toLowerCase())).size !== 3) e.push(`q[${i}] options must differ`);
        if (ground && !ground.includes(a.toLowerCase())) e.push(`q[${i}] answer "${a}" isn't in the row's specs or one-liner`);
      });
    }
  }
  return e;
}

/** Parse `data/parts.jsonl`. Bad lines become errors and are left out of `rows`. */
export function parsePartsDb(text: string, knownCategory?: (id: string) => boolean): PartsDb {
  const rows: PartRow[] = [];
  const errors: ParseIssue[] = [];
  const warnings: ParseIssue[] = [];
  const seen = new Set<string>();
  const lines = text.split("\n");
  lines.forEach((raw, i) => {
    const line = i + 1;
    if (!raw.trim()) return;
    let obj: unknown;
    try { obj = JSON.parse(raw); } catch { errors.push({ line, message: "not valid JSON" }); return; }
    const id = typeof (obj as { id?: unknown })?.id === "string" ? (obj as { id: string }).id : undefined;
    const problems = validateRow(obj, knownCategory);
    if (problems.length) { for (const m of problems) errors.push({ line, id, message: m }); return; }
    const row = obj as PartRow;
    if (seen.has(row.id)) { errors.push({ line, id, message: "duplicate id" }); return; }
    seen.add(row.id);
    const bytes = new TextEncoder().encode(raw).length;
    if (bytes > MAX_ROW_BYTES) errors.push({ line, id, message: `row is ${bytes} bytes (limit ${MAX_ROW_BYTES})` });
    if (!row.sp.some((s) => s[2] === "f")) warnings.push({ line, id, message: "no spec from the maker's own page yet" });
    if (row.o !== "watch") {
      const gaps = standardFields(row.grp).filter((f) => !row.sp.some((s) => s[0] === f.k)).map((f) => f.k);
      if (gaps.length) warnings.push({ line, id, message: `standard fields unknown: ${gaps.join(", ")}` });
    }
    rows.push(row);
  });
  return { rows, errors, warnings, bytes: new TextEncoder().encode(text).length };
}

/**
 * Join parsed files into one database: the hand-made file (`data/parts.jsonl`) and the
 * weekly watch's file (`data/watch.jsonl`). An id found in an earlier file wins; the later
 * copy is reported as an error and left out. Issues keep their own file's line numbers,
 * prefixed with the file name.
 */
export function combinePartsDbs(files: readonly { name: string; db: PartsDb }[]): PartsDb {
  const rows: PartRow[] = [];
  const errors: ParseIssue[] = [];
  const warnings: ParseIssue[] = [];
  const seen = new Set<string>();
  let bytes = 0;
  for (const { name, db } of files) {
    bytes += db.bytes;
    for (const e of db.errors) errors.push({ ...e, message: `${name}: ${e.message}` });
    for (const w of db.warnings) warnings.push({ ...w, message: `${name}: ${w.message}` });
    for (const r of db.rows) {
      if (seen.has(r.id)) { errors.push({ line: 0, id: r.id, message: `${name}: duplicate id (already in an earlier file)` }); continue; }
      seen.add(r.id);
      rows.push(r);
    }
  }
  return { rows, errors, warnings, bytes };
}
