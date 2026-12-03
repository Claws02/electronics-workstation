import type { SchemaRegistry } from "./schema/registry";
import type { CategorySchema, ParameterDefinition } from "./schema/types";
import type { Requirement } from "./types";
import { formatQuantity, formatRangeQuantity } from "./units/format";
import { parseQuantity, parseRange } from "./units/parse";

/**
 * Requirements in schema terms: starter templates per category, constructors
 * that parse unit text, and plain-language descriptions for the UI.
 */

export interface RequirementSpec {
  paramKey: string;
  /** Unit text: "3 A" (one-sided / target), "7-25.2 V" (window). */
  text?: string;
  options?: string[];
  flag?: boolean;
  tolerancePct?: number;
  required?: boolean;
  weight?: number;
  rationale?: string;
}

export class RequirementError extends Error {}

/** Build a requirement from unit text against a schema parameter. Throws RequirementError when the text does not fit. */
export function makeRequirement(schema: CategorySchema, spec: RequirementSpec, origin: Requirement["origin"] = "template"): Requirement {
  const param = schema.parameters.find((p) => p.key === spec.paramKey);
  if (!param) throw new RequirementError(`${schema.id}: no parameter '${spec.paramKey}'.`);
  const base: Requirement = {
    paramKey: param.key,
    required: spec.required ?? param.requiredness === "required",
    weight: spec.weight ?? (param.requiredness === "required" ? 3 : 2),
    rationale: spec.rationale,
    origin
  };
  if (param.dataType !== "quantity") {
    if (param.dataType === "boolean" || param.comparison === "flag") return { ...base, flag: spec.flag ?? true };
    return { ...base, options: spec.options ?? [] };
  }
  if (!spec.text) return base;
  if (param.comparison === "window_covers") {
    const r = parseRange(spec.text, { dimension: param.dimension, plausible: param.plausibleRange });
    if (!r.ok) throw new RequirementError(`${schema.id}.${param.key}: ${r.error}`);
    return { ...base, min: r.min, max: r.max, unit: r.unit };
  }
  const p = parseQuantity(spec.text, { dimension: param.dimension, plausible: param.plausibleRange });
  if (!p.ok) throw new RequirementError(`${schema.id}.${param.key}: ${p.error}`);
  return { ...base, value: p.value, unit: p.unit, tolerancePct: param.comparison === "target" ? spec.tolerancePct ?? 10 : undefined };
}

/** Starter requirements per category: a sensible first filter the user edits. */
export const TEMPLATE_SPECS: Record<string, RequirementSpec[]> = {
  "dc-dc-converter": [
    { paramKey: "v_in", text: "7-25.2 V", rationale: "Lowest to highest voltage your supply delivers (here a 2S–6S LiPo). The part's recommended input range must cover all of it." },
    { paramKey: "i_out", text: "3 A", rationale: "Continuous current your load needs, plus margin." },
    { paramKey: "topology", options: ["buck"], required: false, rationale: "Step-down when the input is always above the output." }
  ],
  microcontroller: [
    { paramKey: "f_cpu", text: "48 MHz", rationale: "Minimum CPU clock for your control loop or workload." },
    { paramKey: "flash", text: "64 KB", rationale: "Program size plus room to grow." },
    { paramKey: "ram", text: "16 KB", rationale: "Working memory for buffers, stacks and the RTOS." }
  ],
  imu: [
    { paramKey: "accel_range", text: "8 g", required: true, rationale: "Largest acceleration you need to measure without clipping." },
    { paramKey: "gyro_range", text: "1000 °/s", required: true, rationale: "Fastest rotation you need to measure without clipping." },
    { paramKey: "interfaces", options: ["spi"], required: false, rationale: "SPI is usual for fast flight-controller sensor reads." }
  ],
  mosfet: [
    { paramKey: "channel_type", options: ["n_channel"], rationale: "N-channel for low-side switching (the common case)." },
    { paramKey: "v_ds", text: "30 V", rationale: "Highest voltage across the switch including spikes. This is compared against an absolute-max rating, so it needs margin." },
    { paramKey: "i_d_continuous", text: "10 A", rationale: "Continuous current through the switch. Headline ratings assume ideal cooling." },
    { paramKey: "r_ds_on", text: "50 mΩ", rationale: "Lower means less heat: loss ≈ I² × R." }
  ],
  capacitor: [
    { paramKey: "capacitance", text: "10 µF", tolerancePct: 20, rationale: "Value you need. Class 2 ceramics lose capacitance under DC bias." },
    { paramKey: "rated_voltage", text: "16 V", rationale: "Rated voltage above your working voltage with margin (ceramics: often 2×)." }
  ],
  connector: [
    { paramKey: "current_per_contact", text: "1 A", rationale: "Current through each contact, at your temperature and with all contacts loaded." },
    { paramKey: "pitch", text: "2.54 mm", tolerancePct: 1, rationale: "Contact spacing; must match the mating part." }
  ],
  motor: [
    { paramKey: "rated_voltage", text: "12 V", rationale: "Supply voltage the motor runs from." },
    { paramKey: "rated_torque", text: "0.05 N·m", rationale: "Continuous torque your mechanism needs, plus margin." }
  ]
};

export function templateRequirements(schema: CategorySchema): Requirement[] {
  return (TEMPLATE_SPECS[schema.id] ?? []).map((s) => makeRequirement(schema, s, "template"));
}

/** Check every template against the registry (used by tests; throws on the first bad template). */
export function validateTemplates(registry: SchemaRegistry): void {
  for (const id of Object.keys(TEMPLATE_SPECS)) {
    const schema = registry.latest(id);
    if (!schema) throw new RequirementError(`Template for unknown category '${id}'.`);
    templateRequirements(schema);
  }
}

function optionLabel(param: ParameterDefinition, v: string): string {
  return ("options" in param ? param.options.find((o) => o.value === v)?.label : undefined) ?? v;
}

/** Plain-language form of what the requirement asks, e.g. "at least 3 A", "covers 7–25.2 V". */
export function describeRequirement(param: ParameterDefinition, req: Requirement): string {
  if (param.dataType === "quantity") {
    const f = (n: number) => formatQuantity(n, param.dimension, { unit: req.unit });
    switch (param.comparison) {
      case "at_least": return req.value === undefined ? "not set" : `at least ${f(req.value)}`;
      case "at_most": return req.value === undefined ? "not set" : `at most ${f(req.value)}`;
      case "target": return req.value === undefined ? "not set" : `${f(req.value)} ±${req.tolerancePct ?? 10}%`;
      case "window_covers":
        if (req.min !== undefined && req.max !== undefined) return `covers ${formatRangeQuantity(req.min, req.max, param.dimension, { unit: req.unit })}`;
        if (req.min !== undefined) return `works down to ${f(req.min)}`;
        if (req.max !== undefined) return `works up to ${f(req.max)}`;
        return "not set";
      default: return "shown for information";
    }
  }
  if (param.dataType === "boolean" || param.comparison === "flag") return req.flag === false ? "must be no" : "must be yes";
  const opts = (req.options ?? []).map((o) => optionLabel(param, o));
  if (!opts.length) return "not set";
  return param.comparison === "includes" ? `includes ${opts.join(", ")}` : `is ${opts.join(" or ")}`;
}

/** Design-side requirement in schema terms, as produced by the design helpers (e.g. power-rail sizing). */
export interface DesignRequirementLike {
  paramKey: string;
  comparison: "window_covers" | "at_least" | "at_most" | "match";
  min?: number;
  max?: number;
  value?: number;
  options?: readonly string[];
  unit: string;
  conditions?: Record<string, number>;
  rationale: string;
}

/** Convert design-helper output (already canonical and in schema keys) into requirements. */
export function requirementsFromDesign(schema: CategorySchema, design: readonly DesignRequirementLike[]): Requirement[] {
  return design.flatMap((d) => {
    const param = schema.parameters.find((p) => p.key === d.paramKey);
    if (!param) return [];
    return [{
      paramKey: d.paramKey,
      min: d.min,
      max: d.max,
      value: d.value,
      options: d.options,
      unit: d.unit || undefined,
      conditions: d.conditions,
      required: param.requiredness === "required",
      weight: param.requiredness === "required" ? 4 : 2,
      rationale: d.rationale,
      origin: "design" as const
    }];
  });
}
