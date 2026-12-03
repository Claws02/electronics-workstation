/**
 * TEMPORARY adapter between the new design flow and the starter seed records.
 *
 * The seed records still use the starter's camelCase spec keys and loose units,
 * and the starter evaluator compares raw numbers. Task B (unit-aware values) and
 * Task C (schema-driven evaluation) replace everything in this file. Units in
 * these templates deliberately match the seed records' units.
 */
import type { DesignRequirement } from "../domain/design/powerRail";
import type { ComponentRecord, ComponentRequirement } from "../domain/types";
import { schemaRegistry } from "../domain/schema";

/** Human-readable labels for the seed records' spec keys. */
export const LEGACY_SPEC_LABELS: Record<string, string> = {
  inputVoltageMin: "Input voltage (min)",
  inputVoltageMax: "Input voltage (max)",
  outputCurrent: "Output current",
  switchingFrequency: "Switching frequency",
  coreClock: "Core clock",
  flash: "Flash memory",
  ram: "RAM",
  adcResolution: "ADC resolution",
  accelRange: "Accelerometer range",
  gyroRange: "Gyroscope range",
  interfaceI2C: "I²C interface",
  interfaceSPI: "SPI interface",
  drainSourceVoltage: "Drain-source voltage",
  continuousDrainCurrent: "Continuous drain current",
  onResistance: "On-resistance"
};

export function specLabel(key: string): string {
  return LEGACY_SPEC_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());
}

/** Schema category id for a seed record, via the registry's legacy aliases. */
export function categoryIdOf(component: ComponentRecord): string | undefined {
  return schemaRegistry.resolveLegacyCategory(component.category)?.id;
}

const req = (key: string, operator: ComponentRequirement["operator"], value: number, unit: string, hint: string, required = true, weight = 3): ComponentRequirement => ({
  key,
  label: specLabel(key),
  operator,
  value,
  unit,
  required,
  weight,
  explanation: hint
});

/** Editable starter requirements per category, for categories that have seed parts. */
export const CATEGORY_TEMPLATES: Record<string, ComponentRequirement[]> = {
  "dc-dc-converter": [
    req("inputVoltageMin", "lte", 7, "V", "Lowest voltage your supply will deliver. The part must work down to it."),
    req("inputVoltageMax", "gte", 25.2, "V", "Highest voltage your supply will deliver. The part must tolerate it."),
    req("outputCurrent", "gte", 3, "A", "Continuous current your load needs, plus margin.")
  ],
  microcontroller: [
    req("coreClock", "gte", 48, "MHz", "Minimum CPU clock for your control loop or workload."),
    req("flash", "gte", 64, "kB", "Program size plus room to grow."),
    req("ram", "gte", 16, "kB", "Working memory for buffers, stacks and the RTOS.")
  ],
  imu: [
    req("accelRange", "gte", 8, "g", "Largest acceleration you need to measure without clipping."),
    req("gyroRange", "gte", 1000, "°/s", "Fastest rotation you need to measure without clipping.")
  ],
  mosfet: [
    req("drainSourceVoltage", "gte", 30, "V", "Highest voltage across the switch, plus spike margin (this is an absolute-max rating)."),
    req("continuousDrainCurrent", "gte", 10, "A", "Continuous current through the switch. Headline ratings assume ideal cooling."),
    req("onResistance", "lte", 0.05, "ohm", "Lower means less heat: loss ≈ I² × R.")
  ]
};

/** Convert power-rail wizard output (schema terms) into the starter evaluator's requirements. */
export function legacyRequirementsFromDesign(requirements: readonly DesignRequirement[]): ComponentRequirement[] {
  const out: ComponentRequirement[] = [];
  for (const r of requirements) {
    if (r.paramKey === "v_in" && r.min !== undefined && r.max !== undefined) {
      out.push(req("inputVoltageMin", "lte", r.min, "V", r.rationale, true, 3));
      out.push(req("inputVoltageMax", "gte", r.max, "V", "Upper end of the same input range: the part must tolerate it.", true, 3));
    } else if (r.paramKey === "i_out" && r.value !== undefined) {
      out.push(req("outputCurrent", "gte", r.value, "A", r.rationale, true, 5));
    } else if (r.paramKey === "v_out" && r.min !== undefined) {
      // Seed records carry no output-range fact: evaluation will correctly report UNKNOWN.
      out.push({ ...req("outputVoltage", "range", r.min, "V", r.rationale, true, 3), label: "Output voltage range", min: r.min, max: r.max });
    } else if (r.paramKey === "i_limit" && r.value !== undefined) {
      out.push({ ...req("currentLimit", "gte", r.value, "A", r.rationale, false, 2), label: "Switch current limit" });
    }
  }
  return out;
}
