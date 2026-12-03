import { DIMENSIONS, type DimensionId } from "./dimensions";

/**
 * Unit table (Phase 1 / Task B).
 *
 * Every unit converts to its dimension's canonical unit (see dimensions.ts):
 *   canonical = value * factor + offset            (linear / affine)
 *   canonical = toCanonical(value)                 (non-linear, e.g. AWG)
 *
 * Conventions that are decisions, not physics:
 * - Memory sizes: KB / kB / KiB = 1024 bytes and MB / MiB = 1024² bytes, the
 *   convention used by MCU datasheets. Data *rates* (kbit/s, Mbps) are SI (1000).
 * - "g" is both gram (mass) and standard gravity (acceleration). Parsing picks
 *   by the expected dimension and refuses to guess when there is none.
 * - Temperature is affine (°F, K). Temperature *differences* are not modelled;
 *   thermal resistance has its own dimension (K/W == °C/W).
 */

export interface UnitDef {
  /** Display symbol, e.g. "mA". */
  symbol: string;
  dimension: DimensionId;
  factor: number;
  offset?: number;
  toCanonical?: (v: number) => number;
  fromCanonical?: (v: number) => number;
  /** Unprefixed display symbol of the unit family, e.g. "A" for "mA". */
  base: string;
  /** SI prefix applied ("" when none). */
  prefix: string;
  /** Whether the family accepts SI prefixes (formatting may re-prefix it). */
  prefixable: boolean;
}

const G0 = 9.80665;
const DEG = Math.PI / 180;
const RPM = (2 * Math.PI) / 60;

export const SI_PREFIXES: ReadonlyArray<readonly [string, number]> = [
  ["T", 1e12], ["G", 1e9], ["M", 1e6], ["k", 1e3], ["", 1],
  ["m", 1e-3], ["µ", 1e-6], ["n", 1e-9], ["p", 1e-12], ["f", 1e-15]
];
/** Typing aliases for prefixes (u and Greek mu for micro). */
const PREFIX_ALIASES: Record<string, string> = { u: "µ", "μ": "µ" };

interface BaseUnit {
  /** Symbols that mean this unit; the first is used for display. */
  names: string[];
  dimension: DimensionId;
  factor: number;
  offset?: number;
  /** Accepts SI prefixes (mA, kΩ, µF...). */
  prefixable?: boolean;
  toCanonical?: (v: number) => number;
  fromCanonical?: (v: number) => number;
}

const NOISE_SUFFIXES = ["/√Hz", "/sqrt(Hz)", "/rtHz", "/rt(Hz)", "/Hz^0.5", "/Hz^(1/2)"];

const BASE_UNITS: BaseUnit[] = [
  { names: ["V"], dimension: "voltage", factor: 1, prefixable: true },
  { names: ["A"], dimension: "current", factor: 1, prefixable: true },
  { names: ["W"], dimension: "power", factor: 1, prefixable: true },
  { names: ["Ω", "ohm", "ohms", "Ohm", "Ohms", "R"], dimension: "resistance", factor: 1, prefixable: true },
  { names: ["F"], dimension: "capacitance", factor: 1, prefixable: true },
  { names: ["H"], dimension: "inductance", factor: 1, prefixable: true },
  { names: ["C"], dimension: "charge", factor: 1, prefixable: true },
  { names: ["Ah"], dimension: "charge", factor: 3600, prefixable: true },
  { names: ["J"], dimension: "energy", factor: 1, prefixable: true },
  { names: ["Wh"], dimension: "energy", factor: 3600, prefixable: true },
  { names: ["Hz"], dimension: "frequency", factor: 1, prefixable: true },
  { names: ["s", "sec"], dimension: "time", factor: 1, prefixable: true },
  { names: ["min"], dimension: "time", factor: 60 },
  { names: ["h", "hr", "hrs", "hours", "hour"], dimension: "time", factor: 3600 },
  { names: ["°C", "degC", "℃", "C"], dimension: "temperature", factor: 1 },
  { names: ["°F", "degF", "℉", "F"], dimension: "temperature", factor: 5 / 9, offset: -32 * (5 / 9) },
  { names: ["K"], dimension: "temperature", factor: 1, offset: -273.15 },
  { names: ["K/W", "°C/W", "degC/W", "C/W"], dimension: "thermal_resistance", factor: 1 },
  { names: ["m"], dimension: "length", factor: 1, prefixable: true },
  { names: ["cm"], dimension: "length", factor: 0.01 },
  { names: ["mil", "mils", "thou"], dimension: "length", factor: 25.4e-6 },
  { names: ["in", "inch", "inches", "\""], dimension: "length", factor: 0.0254 },
  { names: ["m²", "m^2", "m2"], dimension: "area", factor: 1 },
  { names: ["cm²", "cm^2", "cm2"], dimension: "area", factor: 1e-4 },
  { names: ["mm²", "mm^2", "mm2", "sq mm", "sqmm"], dimension: "area", factor: 1e-6 },
  { names: ["g", "gram", "grams"], dimension: "mass", factor: 1e-3, prefixable: true },
  { names: ["oz"], dimension: "mass", factor: 0.028349523125 },
  { names: ["lb", "lbs"], dimension: "mass", factor: 0.45359237 },
  { names: ["N"], dimension: "force", factor: 1, prefixable: true },
  { names: ["gf"], dimension: "force", factor: G0 * 1e-3, prefixable: true },
  { names: ["N·m", "N*m", "Nm", "N.m", "N-m"], dimension: "torque", factor: 1, prefixable: true },
  { names: ["N·cm", "N*cm", "Ncm"], dimension: "torque", factor: 0.01 },
  { names: ["kgf·cm", "kgf*cm", "kgfcm", "kg·cm", "kgcm", "kg-cm"], dimension: "torque", factor: G0 * 0.01 },
  { names: ["oz·in", "oz*in", "ozin", "oz-in"], dimension: "torque", factor: 0.00706155181 },
  { names: ["rad"], dimension: "angle", factor: 1, prefixable: true },
  { names: ["°", "deg", "degree", "degrees"], dimension: "angle", factor: DEG },
  { names: ["rad/s"], dimension: "angular_velocity", factor: 1, prefixable: true },
  { names: ["°/s", "deg/s", "dps", "º/s"], dimension: "angular_velocity", factor: DEG, prefixable: true },
  { names: ["rpm", "RPM", "r/min"], dimension: "angular_velocity", factor: RPM, prefixable: true },
  { names: ["m/s²", "m/s^2", "m/s2"], dimension: "acceleration", factor: 1 },
  // Standard gravity. Only milli/micro variants: "kg" must stay unambiguous as mass.
  { names: ["g", "gn", "gee"], dimension: "acceleration", factor: G0 },
  { names: ["mg", "mgn"], dimension: "acceleration", factor: G0 * 1e-3 },
  { names: ["µg", "ug", "μg"], dimension: "acceleration", factor: G0 * 1e-6 },
  { names: ["rpm/V", "RPM/V", "KV", "Kv"], dimension: "speed_constant", factor: RPM },
  { names: ["rad/s/V"], dimension: "speed_constant", factor: 1 },
  { names: ["N·m/A", "N*m/A", "Nm/A"], dimension: "torque_constant", factor: 1, prefixable: true },
  { names: ["bit", "bits", "b"], dimension: "information", factor: 1 },
  { names: ["kbit", "Kbit", "kb", "Kb"], dimension: "information", factor: 1024 },
  { names: ["Mbit", "Mb"], dimension: "information", factor: 1024 ** 2 },
  { names: ["B", "byte", "bytes"], dimension: "information", factor: 8 },
  { names: ["KB", "kB", "KiB", "kiB", "kbyte", "kbytes"], dimension: "information", factor: 8 * 1024 },
  { names: ["MB", "MiB", "Mbyte"], dimension: "information", factor: 8 * 1024 ** 2 },
  { names: ["GB", "GiB"], dimension: "information", factor: 8 * 1024 ** 3 },
  { names: ["bit/s", "bps", "b/s"], dimension: "data_rate", factor: 1, prefixable: true },
  { names: ["B/s", "Bps"], dimension: "data_rate", factor: 8, prefixable: true },
  { names: ["kbps"], dimension: "data_rate", factor: 1e3 },
  { names: ["Mbps"], dimension: "data_rate", factor: 1e6 },
  { names: ["Gbps"], dimension: "data_rate", factor: 1e9 },
  { names: ["%", "percent", "pct"], dimension: "ratio", factor: 1 },
  { names: ["ppm"], dimension: "ratio", factor: 1e-4 },
  { names: ["count", "pcs", "pc", "x", "positions", "pins", "pin"], dimension: "count", factor: 1 },
  {
    names: ["AWG", "awg"],
    dimension: "area",
    factor: 1,
    toCanonical: awgToSquareMetres,
    fromCanonical: squareMetresToAwg
  }
];

/** American Wire Gauge to conductor cross-section (m²). Gauge 0 is "1/0", -1 is "2/0", ... */
export function awgToSquareMetres(gauge: number): number {
  const dMm = 0.127 * Math.pow(92, (36 - gauge) / 39);
  return (Math.PI / 4) * dMm * dMm * 1e-6;
}

export function squareMetresToAwg(area: number): number {
  const dMm = Math.sqrt((area * 1e6 * 4) / Math.PI);
  return 36 - 39 * (Math.log(dMm / 0.127) / Math.log(92));
}

function expand(): Map<string, UnitDef[]> {
  const map = new Map<string, UnitDef[]>();
  const add = (symbol: string, def: UnitDef) => {
    const list = map.get(symbol) ?? [];
    if (!list.some((d) => d.dimension === def.dimension && d.factor === def.factor && d.offset === def.offset)) list.push(def);
    map.set(symbol, list);
  };
  for (const b of BASE_UNITS) {
    const display = b.names[0];
    for (const name of b.names) {
      const prefixes = b.prefixable ? SI_PREFIXES : ([["", 1]] as const);
      for (const [p, scale] of prefixes) {
        const def: UnitDef = {
          symbol: p + display,
          dimension: b.dimension,
          factor: b.factor * scale,
          offset: b.offset,
          toCanonical: b.toCanonical,
          fromCanonical: b.fromCanonical,
          base: display,
          prefix: p,
          prefixable: !!b.prefixable
        };
        add(p + name, def);
        if (p === "µ") { add("u" + name, def); add("μ" + name, def); }
      }
    }
  }
  return map;
}

const TABLE = expand();

/** Strip a noise-density suffix (/√Hz and spellings), if present. */
function splitNoiseSuffix(symbol: string): string | undefined {
  for (const s of NOISE_SUFFIXES) if (symbol.endsWith(s)) return symbol.slice(0, -s.length);
  return undefined;
}

const NOISE_DIMENSION: Partial<Record<DimensionId, DimensionId>> = {
  acceleration: "acceleration_noise_density",
  angular_velocity: "angular_rate_noise_density"
};

/** All exact (case-sensitive) interpretations of a unit symbol. */
export function lookupUnit(symbol: string): UnitDef[] {
  const direct = TABLE.get(symbol);
  if (direct) return direct;
  const base = splitNoiseSuffix(symbol);
  if (base !== undefined) {
    return lookupUnit(base).flatMap((d) => {
      const dim = NOISE_DIMENSION[d.dimension];
      return dim ? [{ ...d, symbol: `${d.symbol}/√Hz`, base: `${d.base}/√Hz`, dimension: dim }] : [];
    });
  }
  return [];
}

/** Case-insensitive interpretations, used only when the exact lookup finds nothing. */
export function lookupUnitLoose(symbol: string): UnitDef[] {
  const lower = symbol.toLowerCase();
  const out: UnitDef[] = [];
  for (const [key, defs] of TABLE) {
    if (key.toLowerCase() !== lower) continue;
    for (const d of defs) if (!out.some((o) => o.symbol === d.symbol && o.dimension === d.dimension)) out.push(d);
  }
  if (!out.length) {
    const base = splitNoiseSuffix(symbol);
    if (base !== undefined) {
      return lookupUnitLoose(base).flatMap((d) => {
        const dim = NOISE_DIMENSION[d.dimension];
        return dim ? [{ ...d, symbol: `${d.symbol}/√Hz`, base: `${d.base}/√Hz`, dimension: dim }] : [];
      });
    }
  }
  return out;
}

export function normalizePrefix(p: string): string {
  return PREFIX_ALIASES[p] ?? p;
}

export function toCanonical(value: number, unit: UnitDef): number {
  return unit.toCanonical ? unit.toCanonical(value) : value * unit.factor + (unit.offset ?? 0);
}

export function fromCanonical(canonical: number, unit: UnitDef): number {
  return unit.fromCanonical ? unit.fromCanonical(canonical) : (canonical - (unit.offset ?? 0)) / unit.factor;
}

export class UnitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnitError";
  }
}

/** Resolve a unit symbol, optionally constrained to a dimension. Throws UnitError if missing or ambiguous. */
export function resolveUnit(symbol: string, dimension?: DimensionId): UnitDef {
  const candidates = lookupUnit(symbol).filter((d) => !dimension || d.dimension === dimension);
  if (candidates.length === 1) return candidates[0];
  if (!candidates.length) {
    const other = lookupUnit(symbol);
    if (other.length && dimension) {
      throw new UnitError(`“${symbol}” is a ${DIMENSIONS[other[0].dimension].label.toLowerCase()} unit, not ${DIMENSIONS[dimension].label.toLowerCase()}.`);
    }
    throw new UnitError(`Unknown unit “${symbol}”.`);
  }
  throw new UnitError(`“${symbol}” is ambiguous (${candidates.map((c) => DIMENSIONS[c.dimension].label.toLowerCase()).join(" or ")}).`);
}

/**
 * Convert between two units of the same dimension. Cross-dimension conversion is
 * refused, e.g. mAh (charge) to A (current). Without a dimension, the pair of
 * units must share exactly one (so "g" → "kg" is mass, "g" → "m/s²" acceleration).
 */
export function convert(value: number, from: string, to: string, dimension?: DimensionId): number {
  if (dimension) return fromCanonical(toCanonical(value, resolveUnit(from, dimension)), resolveUnit(to, dimension));
  const froms = lookupUnit(from);
  const tos = lookupUnit(to);
  if (!froms.length) throw new UnitError(`Unknown unit “${from}”.`);
  if (!tos.length) throw new UnitError(`Unknown unit “${to}”.`);
  const shared = [...new Set(froms.map((d) => d.dimension))].filter((d) => tos.some((t) => t.dimension === d));
  if (shared.length === 0) {
    throw new UnitError(`Cannot convert ${DIMENSIONS[froms[0].dimension].label.toLowerCase()} (${from}) to ${DIMENSIONS[tos[0].dimension].label.toLowerCase()} (${to}).`);
  }
  if (shared.length > 1) throw new UnitError(`“${from}” → “${to}” is ambiguous (${shared.join(" or ")}).`);
  return convert(value, from, to, shared[0]);
}

/** Guard for comparisons: throws when two dimensions differ. */
export function assertSameDimension(a: DimensionId, b: DimensionId): void {
  if (a !== b) throw new UnitError(`Cannot compare ${DIMENSIONS[a].label.toLowerCase()} with ${DIMENSIONS[b].label.toLowerCase()}.`);
}

/** Units offered in a unit picker, per dimension (common engineering choices, small to large). */
export const UNIT_CHOICES: Record<DimensionId, readonly string[]> = {
  voltage: ["µV", "mV", "V", "kV"],
  current: ["nA", "µA", "mA", "A"],
  power: ["µW", "mW", "W", "kW"],
  resistance: ["mΩ", "Ω", "kΩ", "MΩ"],
  capacitance: ["pF", "nF", "µF", "mF", "F"],
  inductance: ["nH", "µH", "mH", "H"],
  charge: ["nC", "µC", "C", "mAh", "Ah"],
  energy: ["mJ", "J", "mWh", "Wh", "kWh"],
  frequency: ["Hz", "kHz", "MHz", "GHz"],
  time: ["ns", "µs", "ms", "s", "min", "h"],
  temperature: ["°C", "°F", "K"],
  thermal_resistance: ["K/W"],
  length: ["µm", "mm", "cm", "m", "mil", "in"],
  area: ["mm²", "cm²", "m²", "AWG"],
  mass: ["mg", "g", "kg", "oz", "lb"],
  force: ["mN", "N", "gf", "kgf"],
  torque: ["mN·m", "N·m", "N·cm", "kgf·cm", "oz·in"],
  angle: ["°", "rad"],
  angular_velocity: ["°/s", "rad/s", "rpm"],
  acceleration: ["mg", "g", "m/s²"],
  acceleration_noise_density: ["µg/√Hz", "mg/√Hz"],
  angular_rate_noise_density: ["m°/s/√Hz", "°/s/√Hz"],
  speed_constant: ["rpm/V", "rad/s/V"],
  torque_constant: ["mN·m/A", "N·m/A"],
  information: ["bit", "B", "KB", "MB"],
  data_rate: ["bit/s", "kbit/s", "Mbit/s"],
  ratio: ["%", "ppm"],
  count: ["count"]
};
