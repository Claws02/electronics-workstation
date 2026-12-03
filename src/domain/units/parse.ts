import { DIMENSIONS, type DimensionId } from "./dimensions";
import { formatQuantity } from "./format";
import { lookupUnit, lookupUnitLoose, normalizePrefix, toCanonical, type UnitDef } from "./units";

/**
 * Parse human / datasheet quantity text into a canonical value.
 *
 * Accepts: "3.3 V", "500mA", "4k7", "3V3", "4R7", "100n" (with a dimension),
 * "±16 g", "-40 °C", "22 AWG", "1,5 A" (decimal comma), "1e-3 F".
 * A bare number takes `defaultUnit` (the field's unit) and says so in `notes`.
 * Every interpretation that is not literal is reported in `notes`, so the UI
 * can show the user exactly how their text was read.
 */

export interface ParseOptions {
  /** Expected dimension. Disambiguates "g" (gram / gee) and filters wrong-dimension units. */
  dimension?: DimensionId;
  /** Unit assumed for a bare number, e.g. "A". */
  defaultUnit?: string;
  /** Sanity bounds in the canonical unit, used to resolve case-insensitive typing ("ma") and to flag likely unit slips. */
  plausible?: { min?: number; max?: number };
}

export interface ParsedQuantity {
  ok: true;
  /** Value in the dimension's canonical unit. */
  value: number;
  dimension: DimensionId;
  /** Resolved unit symbol, e.g. "mA". */
  unit: string;
  /** Number in `unit` as written. */
  amount: number;
  /** Normalized display, e.g. "500 mA". */
  display: string;
  notes: string[];
  /** True when the value is outside the parameter's plausible range. */
  implausible?: boolean;
}

export interface ParseFailure {
  ok: false;
  error: string;
}

export type ParseResult = ParsedQuantity | ParseFailure;

/** Base symbol used when only a prefix is typed ("4.7k" for a resistance). */
const BASE_SYMBOL: Partial<Record<DimensionId, string>> = {
  voltage: "V", current: "A", power: "W", resistance: "Ω", capacitance: "F", inductance: "H",
  charge: "C", energy: "J", frequency: "Hz", time: "s", length: "m", mass: "g", force: "N"
};

const PREFIX_CHARS = "pnuµμmkKMGT";
const NUMBER = String.raw`[-+]?(?:\d+(?:[.,]\d+)*|[.,]\d+)(?:[eE][-+]?\d+)?`;

function normalizeText(text: string): string {
  return text
    .trim()
    .replace(/[−‒–]/g, (m, offset: number) => (offset === 0 ? "-" : m)) // leading minus variants
    .replace(/\s+/g, " ")
    .replace(/\.$/, "");
}

function parseNumber(raw: string, notes: string[]): number | undefined {
  let s = raw;
  if (s.includes(",")) {
    if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
    else if (/^[-+]?\d*,\d+$/.test(s)) {
      s = s.replace(",", ".");
      notes.push("Read the comma as a decimal point.");
    } else return undefined;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

function inRange(v: number, r?: { min?: number; max?: number }): boolean {
  return !r || ((r.min === undefined || v >= r.min) && (r.max === undefined || v <= r.max));
}

function dimLabel(d: DimensionId): string {
  return DIMENSIONS[d].label.toLowerCase();
}

/** Resolve a unit token to one definition, or explain why it cannot be. */
function chooseUnit(token: string, amount: number, opts: ParseOptions, notes: string[]): UnitDef | string {
  const dim = opts.dimension;
  const exact = lookupUnit(token);
  const exactInDim = exact.filter((d) => !dim || d.dimension === dim);
  if (exactInDim.length === 1) return exactInDim[0];
  if (exactInDim.length > 1) return `“${token}” could be ${exactInDim.map((d) => dimLabel(d.dimension)).join(" or ")}. Pick the field it belongs to.`;

  const loose = lookupUnitLoose(token).filter((d) => !dim || d.dimension === dim);
  if (loose.length === 1) {
    if (loose[0].symbol !== token) notes.push(`Read “${token}” as ${loose[0].symbol}.`);
    return loose[0];
  }
  if (loose.length > 1) {
    const plausible = loose.filter((d) => inRange(toCanonical(amount, d), opts.plausible));
    if (opts.plausible && plausible.length === 1) {
      notes.push(`Read “${token}” as ${plausible[0].symbol} (the only sensible size here).`);
      return plausible[0];
    }
    return `“${token}” is ambiguous: ${loose.map((d) => d.symbol).join(" or ")}? Letter case matters (m = milli, M = mega).`;
  }
  if (exact.length && dim) return `“${token}” is a ${dimLabel(exact[0].dimension)} unit, but this needs ${dimLabel(dim)}.`;
  const elsewhere = dim ? lookupUnitLoose(token) : [];
  if (elsewhere.length) {
    return `“${token}” looks like ${[...new Set(elsewhere.map((d) => `${d.symbol} (${dimLabel(d.dimension)})`))].join(" or ")}, but this needs ${dimLabel(dim!)}.`;
  }
  return `Unknown unit “${token}”.`;
}

function build(amount: number, unit: UnitDef, notes: string[], opts: ParseOptions): ParsedQuantity {
  const value = toCanonical(amount, unit);
  const implausible = !inRange(value, opts.plausible);
  if (implausible) notes.push("That's outside the usual range for this spec. Check the unit.");
  return {
    ok: true,
    value,
    dimension: unit.dimension,
    unit: unit.symbol,
    amount,
    display: unit.base === "AWG" ? `${amount} AWG` : formatQuantity(value, unit.dimension, { unit: unit.symbol, autoPrefix: false }),
    notes,
    implausible: implausible || undefined
  };
}

export function parseQuantity(input: string, opts: ParseOptions = {}): ParseResult {
  const notes: string[] = [];
  let text = normalizeText(input);
  if (!text) return { ok: false, error: "Enter a value." };

  if (/^(±|\+\/-|\+-)/.test(text)) {
    text = text.replace(/^(±|\+\/-|\+-)\s*/, "");
    notes.push("± range: using the magnitude.");
  }

  // AWG written first: "AWG 22", "AWG#22", "AWG 4/0".
  const awgFirst = /^awg\s*#?\s*(\d+)(\/0)?$/i.exec(text);
  if (awgFirst) text = `${awgFirst[1]}${awgFirst[2] ?? ""} AWG`;
  // Aught gauges: "4/0 AWG" == -3.
  const aught = /^(\d)\/0\s*awg$/i.exec(text);
  if (aught) text = `${1 - Number(aught[1])} AWG`;

  // Engineering shorthand: 4k7, 4K7, 2u2, 4R7, 3V3, 2A5.
  const short = new RegExp(String.raw`^(\d+)([${PREFIX_CHARS}RVAF])(\d+)\s*(.*)$`).exec(text);
  if (short) {
    const [, whole, letter, frac, rest] = short;
    const amount = Number(`${whole}.${frac}`);
    let unitToken: string;
    if (letter === "R") unitToken = rest || "Ω";
    else if ("VAF".includes(letter)) unitToken = letter;
    else {
      const prefix = letter === "K" ? "k" : normalizePrefix(letter);
      const base = rest || (opts.dimension ? BASE_SYMBOL[opts.dimension] : undefined) || (opts.defaultUnit ? stripPrefix(opts.defaultUnit) : undefined);
      if (!base) return { ok: false, error: `Add a unit after “${text}”.` };
      unitToken = prefix + base;
    }
    const unit = chooseUnit(unitToken, amount, opts, notes);
    if (typeof unit === "string") return { ok: false, error: unit };
    const parsed = build(amount, unit, notes, opts);
    notes.unshift(`Read shorthand “${whole}${letter}${frac}” as ${parsed.display}.`);
    return parsed;
  }

  const m = new RegExp(String.raw`^(${NUMBER})\s*(.*)$`).exec(text);
  if (!m) return { ok: false, error: `“${input.trim()}” doesn't start with a number.` };
  const amount = parseNumber(m[1], notes);
  if (amount === undefined) return { ok: false, error: `“${m[1]}” isn't a number I can read.` };
  let token = m[2].trim();

  if (!token) {
    if (opts.defaultUnit) {
      token = opts.defaultUnit;
      notes.push(`No unit given: assumed ${opts.defaultUnit}.`);
    } else if (opts.dimension === "count") token = "count";
    else return { ok: false, error: "Add a unit, for example V, mA or kHz." };
  } else if (token.length === 1 && PREFIX_CHARS.includes(token) && opts.dimension && BASE_SYMBOL[opts.dimension]) {
    // Bare prefix: "4.7k" in a resistance field.
    const base = BASE_SYMBOL[opts.dimension]!;
    const prefix = token === "K" ? "k" : normalizePrefix(token);
    if (!lookupUnit(token).some((d) => d.dimension === opts.dimension)) {
      notes.push(`Read “${token}” as ${prefix}${base}.`);
      token = prefix + base;
    }
  }

  const unit = chooseUnit(token, amount, opts, notes);
  return typeof unit === "string" ? { ok: false, error: unit } : build(amount, unit, notes, opts);
}

function stripPrefix(symbol: string): string {
  const defs = lookupUnit(symbol);
  return defs[0]?.base ?? symbol;
}

export interface ParsedRange {
  ok: true;
  min: number;
  max: number;
  dimension: DimensionId;
  unit: string;
  display: string;
  /** True when the text was a single value (min == max). */
  single: boolean;
  notes: string[];
}

const RANGE_SEPARATORS = [/\s+to\s+/i, /\s*–\s*/, /\s*—\s*/, /\s*\.\.\.?\s*/, /\s*…\s*/, /\s*~\s*/];

/**
 * Parse "4.5–60 V", "-40 to 85 °C", "7 V - 25.2 V", or a single value.
 * A unit on only one side applies to both.
 */
export function parseRange(input: string, opts: ParseOptions = {}): ParsedRange | ParseFailure {
  const text = normalizeText(input);
  const splits: Array<[string, string]> = [];
  for (const sep of RANGE_SEPARATORS) {
    const parts = text.split(sep);
    if (parts.length === 2 && parts[0] && parts[1]) splits.push([parts[0], parts[1]]);
  }
  // Hyphen as separator: any "-" that is not a leading sign or an exponent sign.
  for (let i = 1; i < text.length; i++) {
    if (text[i] !== "-") continue;
    const before = text.slice(0, i).trimEnd();
    if (!before || /[eE]$/.test(before) || /[-+]$/.test(before)) continue;
    splits.push([before, text.slice(i + 1).trim()]);
  }

  for (const [l, r] of splits) {
    const right = parseQuantity(r, opts);
    if (!right.ok) continue;
    const leftHasUnit = !new RegExp(String.raw`^${NUMBER}$`).test(l.trim()) && !/^\d+[kKmMuµnpG]?\d*$/.test(l.trim());
    const left = parseQuantity(l, leftHasUnit ? opts : { ...opts, defaultUnit: right.unit });
    if (!left.ok) continue;
    const notes = [...left.notes.filter((n) => !n.startsWith("No unit given")), ...right.notes];
    let [min, max] = [left.value, right.value];
    if (min > max) {
      [min, max] = [max, min];
      notes.push("Swapped the ends so the range runs low to high.");
    }
    return { ok: true, min, max, dimension: right.dimension, unit: right.unit, display: formatRange(min, max, right.dimension, right.unit), single: false, notes };
  }

  const single = parseQuantity(text, opts);
  if (!single.ok) return single;
  return { ok: true, min: single.value, max: single.value, dimension: single.dimension, unit: single.unit, display: single.display, single: true, notes: single.notes };
}

function formatRange(min: number, max: number, dimension: DimensionId, unit: string): string {
  const a = formatQuantity(min, dimension, { unit, autoPrefix: false, withUnit: false });
  const b = formatQuantity(max, dimension, { unit, autoPrefix: false });
  return `${a}–${b}`;
}
