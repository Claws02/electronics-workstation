/**
 * Power-rail sizing assistant (deterministic).
 *
 * Turns plain design inputs (power source, rail voltage, load current) into
 * DC-DC converter requirements expressed in `dc-dc-converter` schema terms,
 * with the reasoning for every number. All margins are explicit assumptions
 * the user can see; nothing here replaces a datasheet-level design review.
 */

export type BatteryChemistry = "li_ion" | "lifepo4" | "nimh" | "alkaline";
export type PowerSource =
  | { kind: "battery"; chemistry: BatteryChemistry; cells: number }
  | { kind: "usb" }
  | { kind: "usb_pd"; volts: 9 | 15 | 20 }
  | { kind: "dc_supply"; volts: number; tolerancePct: number };

export interface PowerRailInputs {
  source: PowerSource;
  railVolts: number;
  loadAmps: number;
  /** Optional short-duration peak (motor start, radio burst). */
  peakAmps?: number;
  /** Continuous-current margin in percent. Default 25. */
  marginPct?: number;
}

/**
 * Typical per-cell voltage windows [assumption]. Real limits depend on the
 * cell datasheet and on the protection circuit's cut-off.
 */
export const CHEMISTRIES: Record<BatteryChemistry, { label: string; min: number; nominal: number; max: number }> = {
  li_ion: { label: "Li-ion / LiPo", min: 3.0, nominal: 3.7, max: 4.2 },
  lifepo4: { label: "LiFePO₄", min: 2.5, nominal: 3.2, max: 3.65 },
  nimh: { label: "NiMH", min: 1.0, nominal: 1.2, max: 1.45 },
  alkaline: { label: "Alkaline (primary)", min: 0.9, nominal: 1.5, max: 1.6 }
};

export type Topology = "buck" | "boost" | "buck_boost";

export interface DesignRequirement {
  /** Parameter key in the dc-dc-converter schema. */
  paramKey: "v_in" | "v_out" | "i_out" | "i_limit";
  label: string;
  comparison: "window_covers" | "at_least";
  min?: number;
  max?: number;
  value?: number;
  unit: "V" | "A";
  rationale: string;
}

export interface PowerRailResult {
  ok: true;
  vin: { min: number; max: number; basis: string };
  topology: Topology;
  topologyReason: string;
  requirements: DesignRequirement[];
  estimates: { outputWatts: number; assumedEfficiencyPct: number; inputWatts: number; lossWatts: number };
  notes: string[];
  ldoHint?: string;
}

export type PowerRailOutcome = PowerRailResult | { ok: false; errors: string[] };

const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;

/** Assumed efficiency used only for the rough heat estimate [assumption]. */
const ASSUMED_EFFICIENCY_PCT = 85;
/** Linear regulators above roughly this dissipation need real thermal design [rule of thumb]. */
const LDO_EASY_WATTS = 0.5;
/** USB VBUS allowance for cable and connector drop at the device [assumption]. */
const USB_MIN_AT_DEVICE = 4.4;

export function inputRange(source: PowerSource): { min: number; max: number; basis: string } | { error: string } {
  switch (source.kind) {
    case "battery": {
      if (!Number.isInteger(source.cells) || source.cells < 1 || source.cells > 24) return { error: "Cell count must be a whole number from 1 to 24." };
      const c = CHEMISTRIES[source.chemistry];
      return {
        min: round(c.min * source.cells),
        max: round(c.max * source.cells),
        basis: `${source.cells}S ${c.label}: ${c.min}–${c.max} V per cell (typical; check your cell datasheet and protection cut-off)`
      };
    }
    case "usb":
      return { min: USB_MIN_AT_DEVICE, max: 5.25, basis: "USB 5 V: up to 5.25 V, down to ~4.4 V at the device after cable drop (assumption)" };
    case "usb_pd":
      return { min: round(source.volts * 0.95), max: round(source.volts * 1.05), basis: `USB-PD fixed ${source.volts} V contract, ±5%` };
    case "dc_supply": {
      if (!(source.volts > 0)) return { error: "Supply voltage must be greater than 0." };
      if (!(source.tolerancePct >= 0 && source.tolerancePct < 100)) return { error: "Supply tolerance must be between 0 and 100%." };
      const t = source.tolerancePct / 100;
      return { min: round(source.volts * (1 - t)), max: round(source.volts * (1 + t)), basis: `${source.volts} V supply, ±${source.tolerancePct}%` };
    }
  }
}

export function sizePowerRail(inputs: PowerRailInputs): PowerRailOutcome {
  const errors: string[] = [];
  const margin = inputs.marginPct ?? 25;
  if (!(inputs.railVolts > 0)) errors.push("Rail voltage must be greater than 0 (negative rails are not supported yet).");
  if (!(inputs.loadAmps > 0)) errors.push("Load current must be greater than 0.");
  if (inputs.peakAmps !== undefined && !(inputs.peakAmps >= inputs.loadAmps)) errors.push("Peak current must be at least the continuous load current.");
  if (!(margin >= 0 && margin <= 200)) errors.push("Margin must be between 0 and 200%.");
  const range = inputRange(inputs.source);
  if ("error" in range) errors.push(range.error);
  if (errors.length || "error" in range) return { ok: false, errors };

  const { railVolts: vout, loadAmps } = inputs;
  const notes: string[] = [];
  let topology: Topology;
  let topologyReason: string;
  if (vout < range.min) {
    topology = "buck";
    topologyReason = `The output (${vout} V) is below the lowest input (${range.min} V), so a step-down (buck) converter fits.`;
    if (range.min - vout < 0.5) {
      notes.push(`Low headroom: at minimum input, only ${round(range.min - vout)} V exceeds the output. Check the converter's dropout and maximum duty cycle.`);
    }
  } else if (vout > range.max) {
    topology = "boost";
    topologyReason = `The output (${vout} V) is above the highest input (${range.max} V), so a step-up (boost) converter fits.`;
    notes.push("A basic boost converter has no output disconnect: the input passes through to the output when off. Pick one with load disconnect if that matters.");
  } else {
    topology = "buck_boost";
    topologyReason = `The input range (${range.min}–${range.max} V) spans the output (${vout} V), so you need a buck-boost converter (or accept an LDO cut-off before the source is empty).`;
  }

  const iout = round(loadAmps * (1 + margin / 100));
  const requirements: DesignRequirement[] = [
    {
      paramKey: "v_in",
      label: "Input voltage range must cover",
      comparison: "window_covers",
      min: range.min,
      max: range.max,
      unit: "V",
      rationale: `${range.basis}. The converter's recommended operating input range must contain all of it. Add transient margin if your source has spikes (long leads, motors, hot-plug).`
    },
    {
      paramKey: "v_out",
      label: "Output voltage range must include",
      comparison: "window_covers",
      min: vout,
      max: vout,
      unit: "V",
      rationale: "The rail you asked for. Adjustable parts must reach it; fixed-output parts must match it."
    },
    {
      paramKey: "i_out",
      label: "Output current rating at least",
      comparison: "at_least",
      value: iout,
      unit: "A",
      rationale: `${loadAmps} A load + ${margin}% margin (assumption: keeps the part below its rating as temperature, tolerance and future features eat headroom).`
    }
  ];
  if (inputs.peakAmps !== undefined && inputs.peakAmps > loadAmps) {
    requirements.push({
      paramKey: "i_limit",
      label: "Switch current limit (guaranteed minimum) at least",
      comparison: "at_least",
      value: round(inputs.peakAmps),
      unit: "A",
      rationale: `Your ${inputs.peakAmps} A peak must not trip current limiting. Compare against the datasheet's minimum current limit, not the typical one. Inductor ripple adds to this in practice.`
    });
  }

  const outputWatts = round(vout * loadAmps, 3);
  const inputWatts = round(outputWatts / (ASSUMED_EFFICIENCY_PCT / 100), 3);
  const lossWatts = round(inputWatts - outputWatts, 3);
  notes.push(`Rough heat estimate: ${lossWatts} W lost at an assumed ${ASSUMED_EFFICIENCY_PCT}% efficiency. Use the chosen part's efficiency curve for the real number.`);

  let ldoHint: string | undefined;
  if (topology === "buck" || (topology === "buck_boost" && vout < range.max)) {
    const worstDissipation = round((range.max - vout) * loadAmps, 3);
    if (worstDissipation <= LDO_EASY_WATTS) {
      ldoHint = `A linear regulator (LDO) may be simpler and quieter: worst-case dissipation is about ${worstDissipation} W at ${range.max} V in.${
        topology === "buck_boost" ? ` It would stop regulating once the input falls near ${vout} V plus its dropout.` : ""
      }`;
    }
  }

  return { ok: true, vin: range, topology, topologyReason, requirements, estimates: { outputWatts, assumedEfficiencyPct: ASSUMED_EFFICIENCY_PCT, inputWatts, lossWatts }, notes, ldoHint };
}
