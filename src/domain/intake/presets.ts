import type { CategorySchema } from "../schema/types";
import type { Requirement } from "../types";
import type { DimensionId } from "../units/dimensions";
import { formatQuantity } from "../units/format";

/**
 * Guided intake (Phase 2 / 2A): "What does this part need to do?"
 *
 * A preset is a common use case for a category. It asks only for the inputs
 * that change the result, says what it assumes for the rest, and drafts
 * requirements with a rationale for every number. Pure and deterministic: the
 * UI renders the questions and shows the result; no engineering logic in React.
 *
 * Margins here are stated starting points, not standards. The evaluator adds
 * its own rule on top: an absolute maximum must sit 20% above the need to PASS.
 */

export type IntakeInput =
  | {
      kind: "quantity";
      key: string;
      label: string;
      help: string;
      dimension: DimensionId;
      canonicalUnit: string;
      /** Unit shown in the field by default. */
      unit: string;
      plausible?: { min?: number; max?: number };
      required: boolean;
      /** Used when the field is left blank, and listed as assumed. */
      assumed?: number;
      /** Values must be strictly positive. */
      positive?: boolean;
    }
  | { kind: "choice"; key: string; label: string; help: string; options: Array<{ value: string; label: string }>; required: boolean; assumed?: string };

export type IntakeAnswers = Record<string, number | string | undefined>;

export interface IntakeChecklistItem {
  key: string;
  label: string;
  status: "done" | "assumed" | "skipped";
  detail: string;
}

export type IntakeResult =
  | { ok: true; requirements: Requirement[]; checklist: IntakeChecklistItem[]; notes: string[]; safety: string[] }
  | { ok: false; missing: string[]; errors: string[] };

export interface UseCasePreset {
  id: string;
  categoryId: string;
  label: string;
  summary: string;
  inputs: IntakeInput[];
  /** Safety notes shown whenever this preset is used. */
  safety?: string[];
  build: (a: ResolvedAnswers, schema: CategorySchema) => { requirements: Requirement[]; notes: string[] };
}

/** Answers after defaults are applied; `given` says which ones the user typed. */
export interface ResolvedAnswers {
  num: (key: string) => number | undefined;
  str: (key: string) => string | undefined;
  given: (key: string) => boolean;
}

// ---------- helpers ----------

const V = (key: string, label: string, help: string, required: boolean, extra: Partial<Extract<IntakeInput, { kind: "quantity" }>> = {}): IntakeInput =>
  ({ kind: "quantity", key, label, help, dimension: "voltage", canonicalUnit: "V", unit: "V", plausible: { min: 0, max: 1000 }, required, positive: true, ...extra });
const A = (key: string, label: string, help: string, required: boolean, extra: Partial<Extract<IntakeInput, { kind: "quantity" }>> = {}): IntakeInput =>
  ({ kind: "quantity", key, label, help, dimension: "current", canonicalUnit: "A", unit: "A", plausible: { min: 0, max: 2000 }, required, positive: true, ...extra });
const AMBIENT: IntakeInput = {
  kind: "quantity", key: "ambient", label: "Hottest ambient (optional)", help: "Air temperature around the part at its worst. Ratings are usually stated at 25 °C.",
  dimension: "temperature", canonicalUnit: "degC", unit: "°C", plausible: { min: -60, max: 200 }, required: false
};
const MOUNTING: IntakeInput = {
  kind: "choice", key: "mounting", label: "Mounting (optional)", help: "Leave blank if either is fine.", required: false,
  options: [{ value: "smd", label: "Surface mount" }, { value: "through_hole", label: "Through-hole" }]
};

const fmt = (v: number, dim: DimensionId, unit?: string) => formatQuantity(v, dim, { unit, digits: 3 });

function req(schema: CategorySchema, r: Omit<Requirement, "required" | "weight" | "origin"> & { required?: boolean; weight?: number }): Requirement | undefined {
  const param = schema.parameters.find((p) => p.key === r.paramKey);
  if (!param) return undefined;
  const required = r.required ?? param.requiredness === "required";
  return { ...r, required, weight: r.weight ?? (required ? 4 : 2), origin: "design" };
}

const compact = (list: Array<Requirement | undefined>) => list.filter((x): x is Requirement => x !== undefined);

/** Allowance for switching overshoot and ringing on hard-switched inductive loads (stated assumption). */
export const RINGING_ALLOWANCE_PCT = 25;
/** Default gate drive for motor-drive gate drivers (stated assumption, editable). */
export const ESC_GATE_DRIVE_V = 10;

// ---------- MOSFET ----------

const escSwitch: UseCasePreset = {
  id: "mosfet-motor-drive",
  categoryId: "mosfet",
  label: "Motor drive / ESC switch",
  summary: "Hard-switched half-bridge FET for a brushless ESC or motor driver (low side, or high side with a bootstrap driver).",
  safety: [
    "LiPo and high-current motor drives can start fires: fuse the battery lead and test at low current first.",
    "Switching spikes depend on layout and bus capacitance. Measure the drain voltage on the real board before trusting the margin."
  ],
  inputs: [
    V("v_bus", "Highest battery / bus voltage", "Fully charged, e.g. 6S LiPo = 25.2 V.", true, { plausible: { min: 0, max: 200 } }),
    A("i_cont", "Continuous current per FET", "Sustained phase current through one switch.", true, { plausible: { min: 0, max: 500 } }),
    V("v_drive", "Gate drive voltage", "From your gate driver. Most ESC drivers give 10–12 V.", false, { assumed: ESC_GATE_DRIVE_V, plausible: { min: 0, max: 30 } }),
    { kind: "quantity", key: "p_cond", label: "Conduction-loss budget per FET (optional)", help: "Heat you can afford in one FET from I² × R_DS(on). Sets the R_DS(on) limit.", dimension: "power", canonicalUnit: "W", unit: "W", plausible: { min: 0, max: 100 }, required: false, positive: true },
    AMBIENT,
    MOUNTING
  ],
  build(a, schema) {
    const vBus = a.num("v_bus")!, i = a.num("i_cont")!, vDrive = a.num("v_drive")!;
    const vPeak = vBus * (1 + RINGING_ALLOWANCE_PCT / 100);
    const notes = [
      `Drain voltage need = ${fmt(vBus, "voltage")} × ${1 + RINGING_ALLOWANCE_PCT / 100} for switching overshoot = ${fmt(vPeak, "voltage")}. The checker then wants the absolute V_DS rating 20% above that to pass (about ${fmt(vPeak * 1.2, "voltage")}).`,
      "Continuous drain-current ratings are stated at 25 °C with ideal cooling. A pass here is not a thermal check: estimate I² × R_DS(on) heat and junction temperature (coming in 2B)."
    ];
    const pCond = a.num("p_cond");
    const rMax = pCond !== undefined ? pCond / (i * i) : undefined;
    if (rMax !== undefined) notes.push(`R_DS(on) limit = ${fmt(pCond!, "power")} ÷ (${fmt(i, "current")})² = ${fmt(rMax, "resistance", "mΩ")} at your gate drive. Hot R_DS(on) is higher than the 25 °C value (2C adds the temperature check).`);
    const ambient = a.num("ambient");
    return {
      notes,
      requirements: compact([
        req(schema, { paramKey: "channel_type", options: ["n_channel"], rationale: "Half bridges use N-channel FETs on both sides (the high side through a bootstrap gate driver)." }),
        req(schema, { paramKey: "v_ds", value: vPeak, unit: "V", rationale: `Highest bus voltage ${fmt(vBus, "voltage")} plus ${RINGING_ALLOWANCE_PCT}% for switching overshoot and ringing.` }),
        req(schema, { paramKey: "i_d_continuous", value: i, unit: "A", conditions: ambient !== undefined ? { t_a: ambient } : undefined, rationale: `Continuous current per FET.${ambient !== undefined ? ` Compared at your ${fmt(ambient, "temperature")} ambient: ratings stated at other temperatures show as a warning.` : ""}` }),
        rMax !== undefined
          ? req(schema, { paramKey: "r_ds_on", value: rMax, unit: "mΩ", conditions: { v_gs: vDrive }, rationale: `Keeps conduction loss under ${fmt(pCond!, "power")} at ${fmt(i, "current")}, at your ${fmt(vDrive, "voltage")} gate drive.` })
          : undefined,
        req(schema, { paramKey: "v_gs", min: 0, max: vDrive, unit: "V", required: false, rationale: `Gate swings 0 to ${fmt(vDrive, "voltage")}. The rating is an absolute maximum, so this shows as a warning at best: keep ringing on the gate inside it.` }),
        a.str("mounting") ? req(schema, { paramKey: "mounting", options: [a.str("mounting")!], required: false, rationale: "Your mounting preference." }) : undefined
      ])
    };
  }
};

const loadSwitch: UseCasePreset = {
  id: "mosfet-load-switch",
  categoryId: "mosfet",
  label: "Load switch",
  summary: "Turn a supply rail or a resistive / capacitive load on and off from a logic signal.",
  safety: ["Inductive loads (motors, solenoids, relays) need a flyback path and more voltage margin than this preset assumes."],
  inputs: [
    { kind: "choice", key: "side", label: "Switch position", help: "High side keeps the load grounded (simplest with a P-channel FET). Low side switches the ground return with an N-channel FET.", required: true,
      options: [{ value: "high", label: "High side (P-channel)" }, { value: "low", label: "Low side (N-channel)" }] },
    V("v_rail", "Rail voltage being switched", "Highest voltage on the switched rail.", true, { plausible: { min: 0, max: 200 } }),
    A("i_load", "Load current", "Continuous current through the switch.", true, { plausible: { min: 0, max: 200 } }),
    V("v_logic", "Logic / gate drive voltage", "Low side: the GPIO or driver voltage on the gate (3.3 V, 5 V…). High side: ignored, the gate is pulled to ground so |V_GS| equals the rail.", false, { assumed: 3.3, plausible: { min: 0, max: 30 } }),
    { kind: "quantity", key: "drop", label: "Allowed voltage drop (optional)", help: "Most the switch may drop at full current. Sets the R_DS(on) limit. Default: 2% of the rail.", dimension: "voltage", canonicalUnit: "V", unit: "mV", plausible: { min: 0, max: 50 }, required: false, positive: true },
    AMBIENT,
    MOUNTING
  ],
  build(a, schema) {
    const high = a.str("side") === "high";
    const vRail = a.num("v_rail")!, i = a.num("i_load")!;
    const vgs = high ? vRail : a.num("v_logic")!;
    const drop = a.num("drop") ?? vRail * 0.02;
    const rMax = drop / i;
    const ambient = a.num("ambient");
    const notes = [
      high
        ? `High side: the gate is pulled to ground, so the FET sees |V_GS| = ${fmt(vRail, "voltage")}. P-channel ratings are entered as magnitudes; the V_GS window is signed (–${fmt(vRail, "voltage")}).`
        : `Low side: the FET is driven at V_GS = ${fmt(vgs, "voltage")}. R_DS(on) is compared only where the datasheet states it at that gate voltage or close to it.`,
      `R_DS(on) limit = ${fmt(drop, "voltage", "mV")} ÷ ${fmt(i, "current")} = ${fmt(rMax, "resistance", "mΩ")}${a.given("drop") ? "" : " (2% drop assumed)"}.`,
      "No overshoot allowance: a resistive or capacitive load is assumed. The checker still wants the absolute V_DS rating 20% above the rail to pass."
    ];
    return {
      notes,
      requirements: compact([
        req(schema, { paramKey: "channel_type", options: [high ? "p_channel" : "n_channel"], rationale: high ? "High-side switch driven by pulling the gate to ground." : "Low-side switch driven straight from logic." }),
        req(schema, { paramKey: "v_ds", value: vRail, unit: "V", rationale: `The switched rail, ${fmt(vRail, "voltage")}.` }),
        req(schema, { paramKey: "i_d_continuous", value: i, unit: "A", conditions: ambient !== undefined ? { t_a: ambient } : undefined, rationale: "Load current through the switch." }),
        req(schema, { paramKey: "r_ds_on", value: rMax, unit: "mΩ", conditions: { v_gs: vgs }, rationale: `Keeps the drop under ${fmt(drop, "voltage", "mV")} at ${fmt(i, "current")} with ${fmt(vgs, "voltage")} on the gate.` }),
        req(schema, { paramKey: "v_gs", min: high ? -vgs : 0, max: high ? 0 : vgs, unit: "V", required: true,
          rationale: high
            ? `The gate sits ${fmt(vRail, "voltage")} below the source when on. Above the V_GS rating the gate oxide fails: add a zener and divider if the rail is close to it.`
            : `Gate swings 0 to ${fmt(vgs, "voltage")}.` }),
        a.str("mounting") ? req(schema, { paramKey: "mounting", options: [a.str("mounting")!], required: false, rationale: "Your mounting preference." }) : undefined
      ])
    };
  }
};

const reversePolarity: UseCasePreset = {
  id: "mosfet-reverse-polarity",
  categoryId: "mosfet",
  label: "Reverse-polarity protection",
  summary: "A P-channel FET in the supply line that conducts with the battery the right way round and blocks it when reversed, with less drop than a diode.",
  safety: [
    "This does not cover load dump or other transients: add a TVS diode sized for your supply.",
    "If the supply can exceed the FET's V_GS rating, clamp the gate with a zener and a series resistor."
  ],
  inputs: [
    V("v_supply", "Highest supply voltage", "E.g. a 12 V lead-acid system can reach 14.4 V while charging.", true, { plausible: { min: 0, max: 100 } }),
    A("i_load", "Load current", "Continuous current drawn through the protection FET.", true, { plausible: { min: 0, max: 200 } }),
    { kind: "quantity", key: "drop", label: "Allowed voltage drop (optional)", help: "Default 100 mV: much less than a Schottky diode.", dimension: "voltage", canonicalUnit: "V", unit: "mV", plausible: { min: 0, max: 5 }, required: false, positive: true, assumed: 0.1 },
    AMBIENT
  ],
  build(a, schema) {
    const v = a.num("v_supply")!, i = a.num("i_load")!, drop = a.num("drop")!;
    const rMax = drop / i;
    return {
      notes: [
        `Gate tied to ground (through a resistor): when on, |V_GS| = ${fmt(v, "voltage")}, and reversed the FET must block ${fmt(v, "voltage")}.`,
        `R_DS(on) limit = ${fmt(drop, "voltage", "mV")} ÷ ${fmt(i, "current")} = ${fmt(rMax, "resistance", "mΩ")}.`
      ],
      requirements: compact([
        req(schema, { paramKey: "channel_type", options: ["p_channel"], rationale: "P-channel in the positive line: the simplest reverse-polarity FET." }),
        req(schema, { paramKey: "v_ds", value: v, unit: "V", rationale: "Blocks the full supply when reversed." }),
        req(schema, { paramKey: "i_d_continuous", value: i, unit: "A", rationale: "Load current." }),
        req(schema, { paramKey: "r_ds_on", value: rMax, unit: "mΩ", conditions: { v_gs: v }, rationale: `Keeps the drop under ${fmt(drop, "voltage", "mV")} with |V_GS| = ${fmt(v, "voltage")}.` }),
        req(schema, { paramKey: "v_gs", min: -v, max: 0, unit: "V", required: true, rationale: "The gate sees the whole supply. Above the V_GS rating, clamp it with a zener." })
      ])
    };
  }
};

// ---------- DC-DC ----------

const stepDown: UseCasePreset = {
  id: "dcdc-step-down",
  categoryId: "dc-dc-converter",
  label: "Step-down rail from a battery or supply",
  summary: "Make a lower fixed rail (5 V, 3.3 V…) from a higher input. For a whole project, the regulator sizing on the project page does more.",
  inputs: [
    V("v_in_min", "Lowest input voltage", "Battery empty, or supply minus tolerance.", true),
    V("v_in_max", "Highest input voltage", "Battery full, or supply plus tolerance.", true),
    V("v_out", "Output voltage", "The rail you need.", true),
    A("i_out", "Load current", "Continuous load on the rail.", true, { plausible: { min: 0, max: 100 } }),
    { kind: "quantity", key: "margin", label: "Current margin", help: "Headroom above the load current.", dimension: "ratio", canonicalUnit: "%", unit: "%", plausible: { min: 0, max: 200 }, required: false, assumed: 25 },
    MOUNTING
  ],
  build(a, schema) {
    const lo = a.num("v_in_min")!, hi = a.num("v_in_max")!, out = a.num("v_out")!, i = a.num("i_out")!, m = a.num("margin")!;
    const iNeed = i * (1 + m / 100);
    return {
      notes: [`Current need = ${fmt(i, "current")} + ${m}% margin = ${fmt(iNeed, "current")}.`, "Thermal estimates need the project's regulator sizing (ambient, efficiency); this preset checks ratings only."],
      requirements: compact([
        req(schema, { paramKey: "topology", options: ["buck"], rationale: "Output below the lowest input: step-down." }),
        req(schema, { paramKey: "v_in", min: lo, max: hi, unit: "V", rationale: `Must operate over ${fmt(lo, "voltage")}–${fmt(hi, "voltage")}.` }),
        req(schema, { paramKey: "v_out", min: out, max: out, unit: "V", rationale: `Must be able to make ${fmt(out, "voltage")}.` }),
        req(schema, { paramKey: "i_out", value: iNeed, unit: "A", rationale: "Load current plus margin." }),
        a.str("mounting") ? req(schema, { paramKey: "mounting", options: [a.str("mounting")!], required: false, rationale: "Your mounting preference." }) : undefined
      ])
    };
  },
};

const alwaysOn: UseCasePreset = {
  id: "dcdc-always-on",
  categoryId: "dc-dc-converter",
  label: "Always-on low-power rail (battery life)",
  summary: "A rail that stays on while the product sleeps, where the regulator's own quiescent current drains the battery.",
  inputs: [
    V("v_in_min", "Lowest input voltage", "Battery empty.", true),
    V("v_in_max", "Highest input voltage", "Battery full.", true),
    V("v_out", "Output voltage", "The rail you need.", true),
    A("i_out", "Peak load current", "Highest current while awake.", true, { unit: "mA", plausible: { min: 0, max: 10 } }),
    A("i_q", "Allowed regulator quiescent current", "The regulator's own no-load draw. For scale: 1 µA drains 1 mAh in about 42 days.", true, { unit: "µA", plausible: { min: 0, max: 0.01 } })
  ],
  build(a, schema) {
    const lo = a.num("v_in_min")!, hi = a.num("v_in_max")!, out = a.num("v_out")!, i = a.num("i_out")!, iq = a.num("i_q")!;
    return {
      notes: [
        `Quiescent current is compared at the datasheet's own input voltage; at ${fmt(hi, "voltage")} it can differ (shown as a condition warning when the datasheet states a different V_IN).`,
        "Typical-only quiescent figures can't pass outright: they show as a warning."
      ],
      requirements: compact([
        req(schema, { paramKey: "topology", options: ["buck"], rationale: "Output below the lowest input: step-down." }),
        req(schema, { paramKey: "v_in", min: lo, max: hi, unit: "V", rationale: `Must operate over ${fmt(lo, "voltage")}–${fmt(hi, "voltage")}.` }),
        req(schema, { paramKey: "v_out", min: out, max: out, unit: "V", rationale: `Must be able to make ${fmt(out, "voltage")}.` }),
        req(schema, { paramKey: "i_out", value: i, unit: "mA", rationale: "Peak load while awake." }),
        req(schema, { paramKey: "i_q", value: iq, unit: "µA", required: true, conditions: { v_in: hi }, rationale: "The battery-life requirement: the regulator's own draw while the load sleeps." })
      ])
    };
  }
};

export const USE_CASE_PRESETS: readonly UseCasePreset[] = [escSwitch, loadSwitch, reversePolarity, stepDown, alwaysOn];

export function presetsFor(categoryId: string): UseCasePreset[] {
  return USE_CASE_PRESETS.filter((p) => p.categoryId === categoryId);
}

export function getPreset(id: string): UseCasePreset | undefined {
  return USE_CASE_PRESETS.find((p) => p.id === id);
}

function describe(input: IntakeInput, v: number | string): string {
  if (input.kind === "choice") return input.options.find((o) => o.value === v)?.label ?? String(v);
  return fmt(v as number, input.dimension, input.unit);
}

/** Validate answers, apply stated defaults, and draft the requirements. */
export function runPreset(preset: UseCasePreset, schema: CategorySchema, answers: IntakeAnswers): IntakeResult {
  const missing: string[] = [];
  const errors: string[] = [];
  const values: Record<string, number | string | undefined> = {};
  const checklist: IntakeChecklistItem[] = [];
  for (const input of preset.inputs) {
    const raw = answers[input.key];
    const given = raw !== undefined && raw !== "" && !(typeof raw === "number" && Number.isNaN(raw));
    if (given) {
      if (input.kind === "quantity") {
        const n = raw as number;
        if (typeof n !== "number" || !Number.isFinite(n)) errors.push(`${input.label}: enter a number.`);
        else if (input.positive && n <= 0) errors.push(`${input.label}: must be more than zero.`);
        else if (input.plausible && ((input.plausible.min !== undefined && n < input.plausible.min) || (input.plausible.max !== undefined && n > input.plausible.max))) {
          errors.push(`${input.label}: ${describe(input, n)} is outside the expected range for this use case.`);
        }
      } else if (!input.options.some((o) => o.value === raw)) errors.push(`${input.label}: choose one of the options.`);
      values[input.key] = raw;
      checklist.push({ key: input.key, label: input.label, status: "done", detail: describe(input, raw!) });
    } else if (input.assumed !== undefined) {
      values[input.key] = input.assumed;
      checklist.push({ key: input.key, label: input.label, status: "assumed", detail: `${describe(input, input.assumed)} assumed. ${input.help}` });
    } else if (input.required) {
      missing.push(input.label);
    } else {
      checklist.push({ key: input.key, label: input.label, status: "skipped", detail: input.help });
    }
  }
  if (!errors.length && preset.id.startsWith("dcdc")) {
    const lo = values.v_in_min as number | undefined, hi = values.v_in_max as number | undefined, out = values.v_out as number | undefined;
    if (lo !== undefined && hi !== undefined && lo > hi) errors.push("Lowest input voltage is above the highest.");
    if (lo !== undefined && out !== undefined && out >= lo) errors.push("A step-down regulator needs the output below the lowest input voltage.");
  }
  if (missing.length || errors.length) return { ok: false, missing, errors };
  const resolved: ResolvedAnswers = {
    num: (k) => (typeof values[k] === "number" ? (values[k] as number) : undefined),
    str: (k) => (typeof values[k] === "string" ? (values[k] as string) : undefined),
    given: (k) => checklist.some((c) => c.key === k && c.status === "done")
  };
  const { requirements, notes } = preset.build(resolved, schema);
  return { ok: true, requirements, checklist, notes, safety: preset.safety ?? [] };
}
