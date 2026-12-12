import { NOT_APPLICABLE } from "./fields";
import { LCSC_COLUMNS, LCSC_FORMAT, LCSC_VERSION, type LcscClass, type LcscGroup, type LcscHeader } from "./lcsc";
import type { PartKind } from "./types";

/**
 * jlcparts → LCSC tier mapping, used by `scripts/lcsc-import.ts`. Pure, so the
 * rules are tested on real catalog attributes.
 *
 * jlcparts stores each parametric attribute as a display format plus SI values
 * with a type ("voltage", "current", ...). We re-render those with units. Rules:
 * - A value whose unit jlcparts doesn't define (acceleration, angular velocity,
 *   bare counts used as bits) is kept only when the seller's description shows the
 *   same number with its unit; otherwise the field stays unknown.
 * - Missing ("NaN") test conditions are dropped; a missing main value drops the field.
 * - "n/a" is written only where the LCSC category itself says the field can't
 *   apply (switching frequency on a linear regulator, gyro fields on an
 *   accelerometer-only part).
 */

export type LutValue = readonly [number | string, string];
export interface LutAttr {
  format: string;
  values: Readonly<Record<string, LutValue>>;
}
/** One attribute of one part: [attribute name, definition] from attributes-lut.json. */
export type LutEntry = readonly [string, LutAttr];

/** Which LCSC subcategories ("category|subcategory" as in the jlcparts manifest) feed each group. */
export const LCSC_SOURCES: Readonly<Record<LcscGroup, readonly string[]>> = {
  mcu: ["Embedded Processors and Controllers|Microcontroller Units (MCUs/MPUs/SOCs)"],
  rf: [
    "RF and Wireless|RF Chips", "RF and Wireless|RF Transceiver ICs",
    "IoT / Communication Modules|Bluetooth Modules", "IoT / Communication Modules|LoRa Modules", "IoT / Communication Modules|RF Modules",
    "IoT / Communication Modules|Wi Fi Modules", "IoT / Communication Modules|Zig Bee Modules"
  ],
  imu: ["Sensors|Accelerometers", "Sensors|Attitude Sensor / Gyroscope"],
  sensor: [
    "Sensors|Ambient Light Sensors", "Sensors|Current Sensors", "Sensors|Pressure Sensors", "Sensors|Temperature and Humidity Sensors",
    "Sensors|Temperature Sensors", "Magnetic Sensors|3d Magnetic Sensors", "Magnetic Sensors|Current Sensors",
    "Magnetic Sensors|Linear Hall Sensors", "Magnetic Sensors|Magnetic Angle Sensors"
  ],
  power: [
    "Power Management|DC-DC Converters", "Power Management|Voltage Regulators - Linear, Low Drop Out (LDO) Regulators",
    "Power Management|Linear Voltage Regulators (LDO)", "Power Management|DC-DC Controllers", "Power Modules|DC-DC Power Modules"
  ],
  "motor-driver": [
    "Motor Driver ICs|Brushed DC Motor Drivers", "Motor Driver ICs|Brushless DC (Bldc) Motor Driver",
    "Motor Driver ICs|Stepper Motor Driver", "Power Management|Motor Driver ICs"
  ],
  mosfet: ["Transistors and Thyristors|MOSFETs", "Silicon Carbide (Si C) Devices|Silicon Carbide Field Effect Transistor (MOSFET)"]
};

export function groupForCategory(category: string, subcategory: string): LcscGroup | undefined {
  const key = `${category}|${subcategory}`;
  return (Object.keys(LCSC_SOURCES) as LcscGroup[]).find((g) => LCSC_SOURCES[g].includes(key));
}

export const kindForCategory = (category: string): PartKind => (/Modules$/.test(category) ? "module" : "chip");

/** Keep Basic and Preferred parts, and Extended parts with at least `minStock` in stock. */
export function keepPart(cls: LcscClass | undefined, stock: number | null | undefined, minStock: number): boolean {
  if (cls === "B" || cls === "P") return true;
  return cls === "E" && (stock ?? 0) >= minStock;
}

export function classOf(attrs: readonly LutEntry[]): LcscClass | undefined {
  const a = attrs.find(([n]) => n === "Basic/Extended");
  const v = a ? Object.values(a[1].values)[0]?.[0] : undefined;
  return v === "Basic" ? "B" : v === "Preferred" ? "P" : v === "Extended" ? "E" : undefined;
}

/* ---------- number and unit rendering ---------- */

const PREFIXES: ReadonlyArray<readonly [number, string]> = [[1e12, "T"], [1e9, "G"], [1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"], [1e-15, "f"]];
const SI_UNIT: Readonly<Record<string, string>> = {
  voltage: "V", current: "A", power: "W", resistance: "Ω", capacitance: "F", charge: "C", frequency: "Hz", time: "s",
  energy: "J", inductance: "H", magnetic_flux_density: "T", data_rate: "bps", voltage_per_current: "V/A", voltage_per_magnetic_flux_density: "V/T"
};
const PLAIN_UNIT: Readonly<Record<string, string>> = { temperature: " °C", percentage: "%", decibel: " dB", decibel_milliwatt: " dBm" };

/** Up to 6 significant digits, float noise removed: 0.0048200000000000005 → "0.00482". */
export function cleanNumber(n: number): string {
  return String(Number(n.toPrecision(6)));
}

/** 0.008 Ω → "8 mΩ", 2.4835e9 Hz → "2.4835 GHz". */
export function siFormat(n: number, unit: string): string {
  if (n === 0) return `0 ${unit}`;
  const abs = Math.abs(n);
  const [scale, prefix] = PREFIXES.find(([s]) => abs >= s * (1 - 1e-9)) ?? PREFIXES[PREFIXES.length - 1];
  return `${cleanNumber(n / scale)} ${prefix}${unit}`;
}

function dataSize(bytes: number): string {
  for (const [size, u] of [[1024 ** 3, "GB"], [1024 ** 2, "MB"], [1024, "KB"]] as const) if (bytes >= size) return `${cleanNumber(bytes / size)} ${u}`;
  return `${cleanNumber(bytes)} B`;
}

/** One value with its unit, or undefined when jlcparts gives no unit for its type (or it's missing). */
export function formatValue([v, type]: LutValue): string | undefined {
  if (v === "NaN" || v === null || v === undefined) return undefined;
  if (type === "identifier" || type === "string") return typeof v === "string" && v.trim() && v.trim() !== "-" ? v.trim() : undefined;
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  if (type in SI_UNIT) return siFormat(v, SI_UNIT[type]);
  if (type in PLAIN_UNIT) return `${cleanNumber(v)}${PLAIN_UNIT[type]}`;
  if (type === "data_size") return dataSize(v);
  if (type === "count" || type === "ratio") return cleanNumber(v);
  return undefined;
}

const PLACEHOLDER = /\$\{([^}]+)\}/g;

/** Fill one piece of a format; "missing" when a placeholder has no value, "nounit" when its type has no unit. */
function fill(piece: string, attr: LutAttr): { text?: string; missing: boolean; nounit: boolean } {
  let missing = false, nounit = false;
  const text = piece.replace(PLACEHOLDER, (_, name: string) => {
    const lv = attr.values[name];
    if (!lv || lv[0] === "NaN") { missing = true; return "?"; }
    const f = formatValue(lv);
    if (f === undefined) { nounit = true; return "?"; }
    return f;
  });
  return { text, missing, nounit };
}

/**
 * Render an attribute as text with units. Test conditions after " @ " lose their
 * missing parts; a list item with no value at all is dropped; a range end that's
 * missing shows as "?". Returns undefined if nothing usable is left or a value
 * has no known unit.
 */
export function renderAttr(attr: LutAttr): string | undefined {
  const at = attr.format.indexOf(" @ ");
  const main = at < 0 ? attr.format : attr.format.slice(0, at);
  const cond = at < 0 ? "" : attr.format.slice(at + 3);
  const items: string[] = [];
  for (const piece of main.split(", ")) {
    const f = fill(piece, attr);
    if (f.nounit) return undefined;
    if (!f.text || !/[0-9A-Za-z]/.test(f.text.replace(/\?/g, ""))) continue;
    items.push(f.text);
  }
  if (!items.length) return undefined;
  const conds = cond ? cond.split(", ").map((c) => fill(c, attr)).filter((c) => !c.missing && !c.nounit && c.text).map((c) => c.text as string) : [];
  return conds.length ? `${items.join(", ")} @ ${conds.join(", ")}` : items.join(", ");
}

/* ---------- reading values back from the seller's description ---------- */

const DESC_PREFIX: Readonly<Record<string, number>> = { "": 1, k: 1e3, K: 1e3, M: 1e6, m: 1e-3, u: 1e-6, "µ": 1e-6, n: 1e-9 };
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * LCSC's description often shows a supply range ("2V~3.6V") where the parametric
 * field keeps one end (3.6). When a range in the description ends at `value`,
 * return it with units, so a maximum isn't shown as if it were the only value.
 */
export function descriptionRange(description: string, value: number, unit: "V" | "A"): string | undefined {
  const re = new RegExp(`^(-?[\\d.]+)([kKMmuµn]?)${unit}~(-?[\\d.]+)([kKMmuµn]?)${unit}$`);
  for (const tok of description.split(/\s+/)) {
    const m = re.exec(tok);
    if (!m) continue;
    const lo = Number(m[1]) * DESC_PREFIX[m[2]], hi = Number(m[3]) * DESC_PREFIX[m[4]];
    if (Number.isFinite(lo) && Number.isFinite(hi) && close(hi, value)) return `${siFormat(lo, unit)} ~ ${siFormat(hi, unit)}`;
  }
  return undefined;
}

/**
 * A ± range whose unit jlcparts doesn't define (g, dps): kept only when the
 * description shows the same number with the unit, e.g. "±16g".
 */
export function confirmedRange(attr: LutAttr, description: string, suffixes: readonly string[], unit: string): string | undefined {
  const nums = Object.values(attr.values).map((v) => v[0]).filter((v): v is number => typeof v === "number");
  if (nums.length !== 2) return undefined;
  const [lo, hi] = [Math.min(...nums), Math.max(...nums)];
  if (!close(lo, -hi)) return undefined;
  const n = cleanNumber(hi);
  const toks = new Set(description.split(/\s+/).map((t) => t.replace(/[,;]$/, "")));
  return suffixes.some((s) => toks.has(`±${n}${s}`)) ? `±${n} ${unit}` : undefined;
}

/** A bare count meant as bits (resolution), kept only when the description says "<n>bit". */
export function confirmedBits(attr: LutAttr, description: string): string | undefined {
  const vals = Object.values(attr.values);
  if (vals.length !== 1 || typeof vals[0][0] !== "number") return undefined;
  const n = cleanNumber(vals[0][0]);
  return new RegExp(`(^|\\s)${n}-?bits?(\\s|$)`, "i").test(description) ? `${n} bit` : undefined;
}

/** "N-Channel" / "P-Channel" when the description names exactly one channel type. */
export function descriptionChannel(description: string): string | undefined {
  const found = new Set(description.split(/\s+/).map((t) => /^([NP])-channel$/i.exec(t)?.[1]?.toUpperCase()).filter(Boolean));
  return found.size === 1 ? `${[...found][0]}-Channel` : undefined;
}

/* ---------- field rules per group ---------- */

interface Ctx {
  get(name: string): LutAttr | undefined;
  desc: string;
  subcategory: string;
}
type Rule = (c: Ctx) => string | undefined;

/** First listed attribute that renders, optionally limited to value types. */
const attr = (names: string | readonly string[], types?: readonly string[]): Rule => (c) => {
  for (const n of typeof names === "string" ? [names] : names) {
    const a = c.get(n);
    if (!a) continue;
    if (types && !Object.values(a.values).every((v) => types.includes(v[1]))) continue;
    const r = renderAttr(a);
    if (r) return r;
  }
  return undefined;
};
const first = (...rules: Rule[]): Rule => (c) => { for (const r of rules) { const v = r(c); if (v !== undefined) return v; } return undefined; };
/** A single voltage, widened to the description's range when one ends at it. */
const voltage = (name: string): Rule => (c) => {
  const a = c.get(name);
  const vals = a ? Object.values(a.values) : [];
  if (a && vals.length === 1 && vals[0][1] === "voltage" && typeof vals[0][0] === "number") {
    return descriptionRange(c.desc, vals[0][0], "V") ?? renderAttr(a);
  }
  return a ? renderAttr(a) : undefined;
};
const bits = (names: readonly string[]): Rule => (c) => { for (const n of names) { const a = c.get(n); const v = a && confirmedBits(a, c.desc); if (v) return v; } return undefined; };
const when = (test: (c: Ctx) => boolean, rule: Rule): Rule => (c) => (test(c) ? rule(c) : undefined);
const fixed = (v: string): Rule => () => v;
const isLinear = (c: Ctx) => /Linear/.test(c.subcategory);
const accelOnly = (c: Ctx) => c.get("Sensor Type") !== undefined && renderAttr(c.get("Sensor Type") as LutAttr) === "Accelerometer";
const countOf = (name: string, one: string, many: string): Rule => (c) => {
  const a = c.get(name);
  const v = a ? Object.values(a.values)[0]?.[0] : undefined;
  return typeof v === "number" && v > 0 ? `${cleanNumber(v)} ${v === 1 ? one : many}` : undefined;
};
const subcatText = (map: Readonly<Record<string, string>>): Rule => (c) => map[c.subcategory];

const COMMON: Readonly<Record<string, Rule>> = {
  pkg: attr("Package"),
  temp: attr("Operating Temperature")
};

export const LCSC_RULES: Readonly<Record<LcscGroup, Readonly<Record<string, Rule>>>> = {
  mcu: {
    core: attr("CPU Core"),
    clk: attr("CPU Maximum Speed", ["frequency"]),
    flash: when((c) => /FLASH/i.test(renderAttr(c.get("Program Memory Type") ?? { format: "", values: {} }) ?? ""), attr("Program Storage Size", ["data_size"])),
    ram: attr("Ram Size", ["data_size"]),
    vdd: first(voltage("Supply Voltage"), attr("Operating Voltage")),
    io: attr("Number of I/O", ["count"]),
    conn: attr(["Interface", "Interface Type"], ["identifier", "string"])
  },
  rf: {
    band: attr(["Frequency Range", "Typical Application Frequency", "Frequency"], ["frequency"]),
    mod: attr(["Wireless Standard", "Applications"], ["identifier", "string"]),
    rate: attr("Data Rate", ["data_rate"]),
    txp: attr(["Output Power (Max)", "Output Power"], ["decibel_milliwatt"]),
    sens: attr("Sensitivity", ["decibel_milliwatt"]),
    rxi: attr("Receive Current", ["current"]),
    vdd: first(voltage("Supply Voltage"), attr("Operating Voltage")),
    iface: attr(["Interface", "Interface Type"], ["identifier", "string"])
  },
  imu: {
    axes: attr("Sensor Type"),
    gfs: first(when(accelOnly, fixed(NOT_APPLICABLE)), (c) => { const a = c.get("Gyroscope Measurement Range (Max)"); return a && confirmedRange(a, c.desc, ["dps", "°/s"], "°/s"); }),
    afs: (c) => { const a = c.get("Acceleration Measurement Range (Max)"); return a && confirmedRange(a, c.desc, ["g", "G"], "g"); },
    gn: when(accelOnly, fixed(NOT_APPLICABLE)),
    vdd: first(voltage("Supply Voltage"), attr("Operating Voltage")),
    iface: attr(["Interface", "Interface Type"], ["identifier", "string"])
  },
  sensor: {
    meas: first(attr("Measurement Type"), subcatText({
      "Ambient Light Sensors": "Ambient light", "Pressure Sensors": "Pressure", "Temperature and Humidity Sensors": "Temperature and humidity",
      "Temperature Sensors": "Temperature", "Current Sensors": "Current", "3d Magnetic Sensors": "3D magnetic field",
      "Linear Hall Sensors": "Magnetic field (linear Hall)", "Magnetic Angle Sensors": "Magnetic angle"
    })),
    range: attr(["Detection Temperature Range", "Temperature Range", "Current Range", "Magnetic Field Range", "Humidity"], ["temperature", "current", "magnetic_flux_density", "percentage"]),
    acc: attr(["Temperature Tolerance", "Tolerance", "Humidity Tolerance"], ["temperature", "percentage"]),
    res: bits(["Temperature Resolution", "Resolution", "Resolution(Bits)", "Output Bit"]),
    idd: attr(["Supply Current", "Operating Current"], ["current"]),
    vdd: first(voltage("Supply Voltage"), attr("Operating Voltage")),
    iface: attr(["Interface", "Interface Type"], ["identifier", "string"])
  },
  power: {
    topo: first(attr("Topology"), when(isLinear, fixed("Linear (LDO)"))),
    vin: first(attr("Operating Voltage"), voltage("Supply Voltage")),
    vout: voltage("Output Voltage"),
    iout: attr("Output Current", ["current"]),
    fsw: first(when(isLinear, fixed(NOT_APPLICABLE)), attr(["Frequency - Switching", "Switching Frequency"], ["frequency"])),
    iq: attr(["Quiescent Current", "Supply Current (Iq)", "Quiescent Current(Iq)"], ["current"]),
    drop: attr("Voltage Dropout", ["voltage", "current"]),
    sby: attr("Standby Current", ["current"])
  },
  "motor-driver": {
    mtype: first(subcatText({ "Brushed DC Motor Drivers": "Brushed DC", "Brushless DC (Bldc) Motor Driver": "Brushless DC (BLDC)", "Stepper Motor Driver": "Stepper" }), attr("Drive Type")),
    vm: attr("Motor Drive Voltage(Vm)", ["voltage"]),
    iout: attr("Output Current", ["current"]),
    cfg: first(countOf("Number of H-Bridges", "H-bridge", "H-bridges"), countOf("Number of Half Bridges", "half-bridge", "half-bridges")),
    ctrl: attr("Interface", ["identifier", "string"])
  },
  mosfet: {
    pol: first(attr("Type", ["identifier", "string"]), (c) => descriptionChannel(c.desc)),
    vds: attr("Drain to Source Voltage", ["voltage"]),
    id: attr("Continuous Drain Current (Id)", ["current"]),
    rds: attr("Drain-Source On Resistance (RDS(on))", ["resistance", "voltage", "current"]),
    vgsth: attr("Gate Threshold Voltage (Vgs(th) @ Id)", ["voltage", "current"]),
    qg: attr("Total Gate Charge (Qg @ Vgs)", ["charge", "voltage"]),
    vgs: attr("VGS", ["voltage"])
  }
};

/** Map one part's attributes to standard (and extra) field values. Fields with no value are left out. */
export function mapSpecs(grp: LcscGroup, attrs: readonly LutEntry[], description: string, subcategory: string): Record<string, string> {
  const byName = new Map<string, LutAttr>();
  for (const [n, a] of attrs) if (!byName.has(n)) byName.set(n, a);
  const ctx: Ctx = { get: (n) => byName.get(n), desc: description ?? "", subcategory };
  const out: Record<string, string> = {};
  for (const [k, rule] of Object.entries({ ...LCSC_RULES[grp], ...COMMON })) {
    const v = rule(ctx);
    if (v !== undefined && v.trim()) out[k] = v.trim();
  }
  return out;
}

/* ---------- building catalog lines ---------- */

export interface JlcPriceBreak { qFrom: number; qTo: number | null; price: number }

export function priceBreaks(price: readonly JlcPriceBreak[] | null | undefined): [number, number][] {
  const byQty = new Map<number, number>();
  for (const b of price ?? []) {
    if (Number.isInteger(b.qFrom) && b.qFrom > 0 && typeof b.price === "number" && b.price > 0 && !byQty.has(b.qFrom)) byQty.set(b.qFrom, Number(b.price.toPrecision(6)));
  }
  return [...byQty.entries()].sort((a, b) => a[0] - b[0]);
}

export const JLC_DATASHEET_BASE = "https://jlcpcb.com/api/file/downloadByFileSystemAccessId/";

export function shortDatasheet(url: string | null | undefined, base = JLC_DATASHEET_BASE): string {
  if (!url) return "";
  if (url.startsWith(base) && /^\d+$/.test(url.slice(base.length))) return url.slice(base.length);
  return url.startsWith("https://") ? url : "";
}

export interface CatalogInput {
  lcsc: string;
  mpn: string;
  description: string;
  datasheet: string | null;
  price: readonly JlcPriceBreak[] | null;
  stock: number | null;
  attrs: readonly LutEntry[];
  category: string;
  subcategory: string;
}

/** One catalog line (LCSC_COLUMNS order), or undefined when the part isn't kept. */
export function catalogLine(p: CatalogInput, minStock: number): unknown[] | undefined {
  const grp = groupForCategory(p.category, p.subcategory);
  const cls = classOf(p.attrs);
  if (!grp || !keepPart(cls, p.stock, minStock)) return undefined;
  const mfrAttr = p.attrs.find(([n]) => n === "Manufacturer");
  const mfr = (mfrAttr && renderAttr(mfrAttr[1])) || "(maker not listed)";
  return [p.lcsc, p.mpn.trim(), mfr, grp, kindForCategory(p.category), cls, Math.max(0, Math.trunc(p.stock ?? 0)), priceBreaks(p.price), shortDatasheet(p.datasheet), p.subcategory, mapSpecs(grp, p.attrs, p.description, p.subcategory)];
}

export function catalogHeader(created: string, at: string, minStock: number): LcscHeader {
  return { fmt: LCSC_FORMAT, v: LCSC_VERSION, from: "https://yaqwsx.github.io/jlcparts/", created, at, cur: "USD", minStock, dsBase: JLC_DATASHEET_BASE, cols: LCSC_COLUMNS };
}
