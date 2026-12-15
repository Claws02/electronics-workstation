import { priceAt } from "./query";
import type { PartGroup, PartRow } from "./types";

/**
 * The standard field list: every part in a group records the same specs, under
 * the same short key, so parts line up in a table and a gap is visible.
 * A key that the row doesn't have is UNKNOWN (never assumed).
 * The value "n/a" means the field doesn't apply to that part (e.g. switching
 * frequency on a linear regulator).
 */
export interface FieldDef {
  k: string;
  label: string;
}

/** Recorded for every part, whatever its group. */
export const COMMON_FIELDS: readonly FieldDef[] = [
  { k: "pkg", label: "Package" },
  { k: "temp", label: "Operating temperature" }
];

export const GROUP_FIELDS: Record<PartGroup, readonly FieldDef[]> = {
  mcu: [
    { k: "core", label: "Core" },
    { k: "clk", label: "Max clock" },
    { k: "flash", label: "Flash" },
    { k: "ram", label: "RAM" },
    { k: "vdd", label: "Supply voltage" },
    { k: "io", label: "I/O pins" },
    { k: "conn", label: "Interfaces" }
  ],
  rf: [
    { k: "band", label: "Frequency" },
    { k: "mod", label: "Modulation / protocol" },
    { k: "rate", label: "Max data rate" },
    { k: "txp", label: "Max TX power" },
    { k: "sens", label: "RX sensitivity" },
    { k: "rxi", label: "RX current" },
    { k: "vdd", label: "Supply voltage" },
    { k: "iface", label: "Host interface" }
  ],
  imu: [
    { k: "axes", label: "Sensors" },
    { k: "gfs", label: "Gyro range" },
    { k: "afs", label: "Accel range" },
    { k: "gn", label: "Gyro noise density" },
    { k: "an", label: "Accel noise density" },
    { k: "idd", label: "Supply current" },
    { k: "vdd", label: "Supply voltage" },
    { k: "iface", label: "Interface" }
  ],
  sensor: [
    { k: "meas", label: "Measures" },
    { k: "range", label: "Range" },
    { k: "acc", label: "Accuracy" },
    { k: "res", label: "Resolution or noise" },
    { k: "idd", label: "Supply current" },
    { k: "vdd", label: "Supply voltage" },
    { k: "iface", label: "Interface" }
  ],
  power: [
    { k: "topo", label: "Type" },
    { k: "vin", label: "Input voltage" },
    { k: "vout", label: "Output voltage" },
    { k: "iout", label: "Output current" },
    { k: "fsw", label: "Switching frequency" },
    { k: "iq", label: "Quiescent current" }
  ],
  "motor-driver": [
    { k: "mtype", label: "Motor type" },
    { k: "vm", label: "Motor supply" },
    { k: "iout", label: "Output current" },
    { k: "cfg", label: "Output stage" },
    { k: "ctrl", label: "Control interface" }
  ],
  mosfet: [
    { k: "pol", label: "Channel" },
    { k: "vds", label: "Drain-source voltage" },
    { k: "id", label: "Continuous drain current" },
    { k: "rds", label: "On-resistance (max)" },
    { k: "vgsth", label: "Gate threshold (max)" },
    { k: "qg", label: "Gate charge (max)" }
  ],
  bjt: [
    { k: "pol", label: "Polarity" },
    { k: "vceo", label: "Collector-emitter voltage (max)" },
    { k: "ic", label: "Collector current (max)" },
    { k: "hfe", label: "DC current gain (min)" },
    { k: "vcesat", label: "Saturation voltage (max)" },
    { k: "pd", label: "Power dissipation (max)" }
  ],
  led: [
    { k: "color", label: "Color / color temperature" },
    { k: "vf", label: "Forward voltage" },
    { k: "if", label: "Current (test / max)" },
    { k: "lum", label: "Luminous intensity" },
    { k: "angle", label: "Viewing angle" }
  ],
  switch: [
    { k: "stype", label: "Type" },
    { k: "circ", label: "Circuit" },
    { k: "rating", label: "Contact rating" },
    { k: "mount", label: "Mounting" },
    { k: "life", label: "Rated life" }
  ],
  "fpga-soc": [],
  compute: [],
  passive: [
    { k: "ptype", label: "Type" },
    { k: "val", label: "Value" },
    { k: "tol", label: "Tolerance" },
    { k: "rating", label: "Power or voltage rating" }
  ],
  interconnect: [],
  other: []
};

export const NOT_APPLICABLE = "n/a";

/** The spec keys a group's parts should all have: group fields, then the common ones. */
export function standardFields(grp: PartGroup): readonly FieldDef[] {
  return [...GROUP_FIELDS[grp], ...COMMON_FIELDS];
}

const LABEL_BY_KEY = new Map<string, string>();
for (const f of COMMON_FIELDS) LABEL_BY_KEY.set(f.k, f.label);
for (const list of Object.values(GROUP_FIELDS)) for (const f of list) if (!LABEL_BY_KEY.has(f.k)) LABEL_BY_KEY.set(f.k, f.label);

/** Display label for a spec: a standard key's label, or the free label as written (watch rows). */
export function fieldLabel(grp: PartGroup, key: string): string {
  return standardFields(grp).find((f) => f.k === key)?.label ?? LABEL_BY_KEY.get(key) ?? key;
}

export function isStandardKey(grp: PartGroup, key: string): boolean {
  return standardFields(grp).some((f) => f.k === key);
}

/** The value a row records for a standard key, if any. */
export function fieldValue(row: PartRow, key: string): string | undefined {
  return row.sp.find((s) => s[0] === key)?.[1];
}

export interface CheckItem {
  label: string;
  known: boolean;
}

/**
 * How complete a row is against the standard: every group field, every common
 * field, plus the four buying facts (datasheet, price at 1, price at 100, lead time).
 */
export function coverage(row: PartRow): { known: number; total: number; missing: string[] } {
  const items: CheckItem[] = standardFields(row.grp).map((f) => ({ label: f.label, known: fieldValue(row, f.k) !== undefined }));
  const offers = row.buy ?? [];
  items.push({ label: "Datasheet", known: row.ds !== undefined });
  items.push({ label: "Price at 1", known: priceAt(row, 1) !== undefined });
  items.push({ label: "Price at 100", known: (priceAt(row, 100)?.atQty ?? 0) > 1 });
  items.push({ label: "Lead time", known: offers.some((o) => o.lt !== undefined) });
  const missing = items.filter((i) => !i.known).map((i) => i.label);
  return { known: items.length - missing.length, total: items.length, missing };
}
