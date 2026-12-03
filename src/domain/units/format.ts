import type { DimensionId } from "./dimensions";
import { SI_PREFIXES, fromCanonical, lookupUnit, type UnitDef } from "./units";

/** Default display unit per dimension (what a hardware engineer expects to read). */
const DEFAULT_DISPLAY: Record<DimensionId, string> = {
  voltage: "V", current: "A", power: "W", resistance: "Ω", capacitance: "F", inductance: "H",
  charge: "C", energy: "J", frequency: "Hz", time: "s", temperature: "°C", thermal_resistance: "K/W",
  length: "m", area: "mm²", mass: "g", force: "N", torque: "N·m", angle: "°", angular_velocity: "°/s",
  acceleration: "g", acceleration_noise_density: "µg/√Hz", angular_rate_noise_density: "°/s/√Hz",
  speed_constant: "rpm/V", torque_constant: "N·m/A", information: "bit", data_rate: "bit/s",
  ratio: "%", count: "count"
};

export interface FormatOptions {
  /** Preferred unit symbol (e.g. the unit the user typed or the datasheet used). */
  unit?: string;
  /** Re-pick the SI prefix so the number reads well (0.0005 A → 500 µA). Default true. */
  autoPrefix?: boolean;
  /** Significant digits. Default 4. */
  digits?: number;
  /** Include the unit symbol. Default true. */
  withUnit?: boolean;
}

/** Round to significant digits and drop trailing zeros, without exponent notation in normal ranges. */
export function formatNumber(n: number, digits = 4): string {
  if (n === 0) return "0";
  const rounded = Number(n.toPrecision(digits));
  const abs = Math.abs(rounded);
  if (abs >= 1e-4 && abs < 1e9) return String(rounded).replace(/e\+?/, "e");
  return rounded.toExponential(Math.max(0, digits - 1)).replace(/\.?0+e/, "e");
}

function pickUnit(symbol: string, dimension: DimensionId): UnitDef | undefined {
  return lookupUnit(symbol).find((d) => d.dimension === dimension);
}

/** Prefixes formatting may choose per unit family. Families not listed keep the unit as given. */
const ELECTRICAL = ["G", "M", "k", "", "m", "µ", "n", "p"];
const ALLOWED_PREFIXES: Record<string, string[]> = {
  V: ELECTRICAL, A: ELECTRICAL, W: ELECTRICAL, "Ω": ELECTRICAL, F: ELECTRICAL, H: ELECTRICAL, C: ELECTRICAL,
  J: ELECTRICAL, Hz: ["G", "M", "k", "", "m"], s: ["", "m", "µ", "n", "p"], m: ["", "m", "µ"],
  N: ["k", "", "m"], "bit/s": ["G", "M", "k", ""], "B/s": ["G", "M", "k", ""]
};

function rePrefix(canonical: number, unit: UnitDef, dimension: DimensionId): UnitDef {
  if (dimension === "time" && Math.abs(canonical) >= 3600) return pickUnit("h", dimension) ?? unit;
  const allowed = dimension === "mass" ? ["k", "", "m"] : ALLOWED_PREFIXES[unit.base];
  if (!unit.prefixable || !allowed || canonical === 0) return unit;
  const familyFactor = unit.factor / (SI_PREFIXES.find(([p]) => p === unit.prefix)?.[1] ?? 1);
  const inBase = Math.abs(canonical / familyFactor);
  const choices = SI_PREFIXES.filter(([p]) => allowed.includes(p));
  for (const [p, scale] of choices) {
    if (inBase / scale >= 1 - 1e-9) return pickUnit(p + unit.base, dimension) ?? unit;
  }
  const smallest = choices[choices.length - 1][0];
  return pickUnit(smallest + unit.base, dimension) ?? unit;
}

function formatInformation(bits: number, opts: FormatOptions): string {
  const digits = opts.digits ?? 4;
  if (!Number.isInteger(bits) || bits % 8 !== 0) return `${formatNumber(bits, digits)} bit`;
  const bytes = bits / 8;
  for (const [symbol, size] of [["GB", 1024 ** 3], ["MB", 1024 ** 2], ["KB", 1024]] as const) {
    if (bytes >= size && bytes % (size / 1024) === 0) return `${formatNumber(bytes / size, digits)} ${symbol}`;
  }
  return bits <= 64 ? `${bits} bit` : `${bytes} B`;
}

/** Format a canonical value for display. */
export function formatQuantity(canonical: number, dimension: DimensionId, opts: FormatOptions = {}): string {
  const withUnit = opts.withUnit ?? true;
  if (dimension === "information" && (!opts.unit || opts.autoPrefix !== false)) {
    const s = formatInformation(canonical, opts);
    return withUnit ? s : s.split(" ")[0];
  }
  if (dimension === "count") return formatNumber(canonical, opts.digits ?? 6);
  let unit = pickUnit(opts.unit ?? DEFAULT_DISPLAY[dimension], dimension) ?? pickUnit(DEFAULT_DISPLAY[dimension], dimension);
  if (!unit) return formatNumber(canonical, opts.digits);
  if (opts.autoPrefix !== false) unit = rePrefix(canonical, unit, dimension);
  const amount = fromCanonical(canonical, unit);
  const num = unit.base === "AWG" ? String(Math.round(amount)) : formatNumber(amount, opts.digits);
  if (!withUnit) return num;
  const tight = unit.symbol === "%" || unit.symbol === "°";
  return tight ? `${num}${unit.symbol}` : `${num} ${unit.symbol}`;
}

/** "4.5–60 V" (unit shown once). */
export function formatRangeQuantity(min: number, max: number, dimension: DimensionId, opts: FormatOptions = {}): string {
  if (min === max) return formatQuantity(min, dimension, opts);
  // Pick one unit for both ends, based on the larger magnitude.
  const ref = Math.abs(max) >= Math.abs(min) ? max : min;
  const full = formatQuantity(ref, dimension, opts);
  const unitSymbol = full.replace(/^[-\d.e]+\s?/, "");
  const shared: FormatOptions = { ...opts, unit: unitSymbol || opts.unit, autoPrefix: false };
  if (dimension === "information") return `${formatQuantity(min, dimension, opts)}–${formatQuantity(max, dimension, opts)}`;
  // A dash after a negative number reads as a minus sign ("-12-12 V"), so signed ranges use "to".
  const sep = min < 0 ? " to " : "–";
  return `${formatQuantity(min, dimension, { ...shared, withUnit: false })}${sep}${formatQuantity(max, dimension, shared)}`;
}
