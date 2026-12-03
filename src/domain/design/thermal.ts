import type { CategorySchema } from "../schema/types";
import type { CheckStatus, ComponentRecord, Requirement, RequirementEvaluation, SpecValue } from "../types";
import type { PowerRailInputs } from "./powerRail";

/**
 * Per-candidate thermal checks for a sized power rail (deterministic estimate).
 *
 *   loss  = P_out × (100 / η − 1)
 *   T_J   ≈ T_A + loss × θJA
 *
 * η comes from the part's efficiency figure if it has one, else the user's
 * target, else an assumed 85%. θJA is measured on a standard test board, so the
 * real board can be better or worse. This is a screening estimate, not a
 * thermal design.
 */

/** Efficiency assumed when neither the part nor the user gives one [assumption]. */
export const ASSUMED_EFFICIENCY_PCT = 85;
/** Headroom below the recommended max junction temperature for a PASS, °C [rule of thumb]. */
export const TJ_HEADROOM_REC_C = 10;
/** Headroom below the absolute max junction temperature for a PASS, °C [rule of thumb]. */
export const TJ_HEADROOM_ABS_C = 20;

const fmtW = (w: number) => `${Math.round(w * 1000) / 1000} W`;
const fmtC = (c: number) => `${Math.round(c * 10) / 10} °C`;

function pseudoRequirement(paramKey: string, rationale: string): Requirement {
  return { paramKey, required: true, weight: 3, rationale, origin: "design" };
}

function values(record: ComponentRecord, key: string, qualifier: string): SpecValue[] {
  return (record.specifications[key] ?? []).filter((v) => v.qualifier === qualifier && typeof v.value === "number");
}

interface LossEstimate {
  lossWatts: number;
  efficiencyPct: number;
  basis: string;
  used: SpecValue[];
}

export function estimateLoss(record: ComponentRecord, inputs: PowerRailInputs): LossEstimate {
  const outputWatts = inputs.railVolts * inputs.loadAmps;
  const partEff = values(record, "efficiency", "typ");
  let efficiencyPct: number;
  let basis: string;
  let used: SpecValue[] = [];
  if (partEff.length) {
    // Conservative: the lowest stated typical efficiency.
    const sv = [...partEff].sort((a, b) => (a.value as number) - (b.value as number))[0];
    efficiencyPct = sv.value as number;
    basis = `the part's typical efficiency of ${efficiencyPct}%`;
    used = [sv];
  } else if (inputs.efficiencyTargetPct !== undefined) {
    efficiencyPct = inputs.efficiencyTargetPct;
    basis = `your ${efficiencyPct}% efficiency target (no efficiency figure on file for this part)`;
  } else {
    efficiencyPct = ASSUMED_EFFICIENCY_PCT;
    basis = `an assumed ${efficiencyPct}% efficiency (no figure on file and no target set)`;
  }
  return { lossWatts: outputWatts * (100 / efficiencyPct - 1), efficiencyPct, basis, used };
}

/** Thermal checks for one candidate. Empty when the inputs don't ask for any. */
export function thermalChecks(record: ComponentRecord, schema: CategorySchema, inputs: PowerRailInputs): RequirementEvaluation[] {
  if (record.categoryId !== schema.id || schema.id !== "dc-dc-converter") return [];
  const out: RequirementEvaluation[] = [];
  const isController = record.specifications.integration?.[0]?.value === "controller";
  const loss = estimateLoss(record, inputs);

  if (inputs.ambientC !== undefined) {
    const req = pseudoRequirement("t_j", `Estimated from ${inputs.ambientC} °C ambient, the regulator's heat loss and its θJA.`);
    const base = { paramKey: "t_j", label: "Estimated junction temperature", requirement: req };
    if (isController) {
      out.push({ ...base, status: "not_applicable", used: [], notes: [], explanation: "A controller drives external MOSFETs, so most heat is in those parts. Check them instead." });
    } else {
      const thetaMax = values(record, "r_th_ja", "max");
      const thetaTyp = values(record, "r_th_ja", "typ");
      const theta = thetaMax[0] ?? thetaTyp[0];
      const recMax = values(record, "t_j", "rec_max")[0];
      const absMax = values(record, "t_j", "abs_max")[0];
      const limit = recMax ?? absMax;
      if (!theta || !limit) {
        const missing = [!theta && "θJA (thermal resistance)", !limit && "maximum junction temperature"].filter(Boolean).join(" and ");
        out.push({ ...base, status: "unknown", used: [], notes: [], explanation: `Can't estimate: no ${missing} on file. Missing data is not a pass.` });
      } else {
        const tj = inputs.ambientC + loss.lossWatts * (theta.value as number);
        const headroom = recMax ? TJ_HEADROOM_REC_C : TJ_HEADROOM_ABS_C;
        const lim = limit.value as number;
        const limitText = `${recMax ? "recommended max" : "absolute max"} ${fmtC(lim)}`;
        let status: CheckStatus;
        let explanation: string;
        const calc = `${fmtC(inputs.ambientC)} + ${fmtW(loss.lossWatts)} × ${theta.value} K/W ≈ ${fmtC(tj)}`;
        if (tj > lim) {
          status = "fail";
          explanation = `${calc}, above the ${limitText}.`;
        } else if (tj > lim - headroom) {
          status = "warning";
          explanation = `${calc}, within ${headroom} °C of the ${limitText}.`;
        } else {
          status = "pass";
          explanation = `${calc}, at least ${headroom} °C below the ${limitText}.`;
        }
        const notes = [
          `Heat loss based on ${loss.basis}.`,
          "θJA is measured on a standard test board: your copper area, airflow and neighbouring parts change it. Use the datasheet's thermal derating curve to confirm."
        ];
        if (!thetaMax.length) {
          notes.push("Only a typical θJA is on file.");
          if (status === "pass") status = "warning";
        }
        if (!loss.used.length) {
          notes.push("No efficiency figure on file for this part, so the loss is an estimate from an assumption.");
          if (status === "pass") status = "warning";
        }
        if (!recMax) notes.push("Only an absolute-maximum junction rating is on file: that's a stress limit, not an operating limit.");
        out.push({ ...base, status, used: [...loss.used, theta, limit], notes, explanation });
      }
    }
  }

  if (inputs.maxHeatWatts !== undefined) {
    const req = pseudoRequirement("heat_budget", `Your heat budget of ${inputs.maxHeatWatts} W.`);
    const base = { paramKey: "heat_budget", label: "Estimated heat loss", requirement: req };
    const estimate = `About ${fmtW(loss.lossWatts)} lost (based on ${loss.basis})`;
    if (!loss.used.length) {
      out.push({ ...base, status: "unknown", used: [], notes: [`${estimate}.`], explanation: "No efficiency figure on file for this part, so the heat budget can't be checked. Missing data is not a pass." });
    } else {
      const ok = loss.lossWatts <= inputs.maxHeatWatts;
      out.push({
        ...base,
        status: ok ? "warning" : "fail",
        used: loss.used,
        notes: ["Efficiency figures are typical values: confirm on the efficiency curve at your load."],
        explanation: ok ? `${estimate}, within your ${inputs.maxHeatWatts} W budget.` : `${estimate}, more than your ${inputs.maxHeatWatts} W budget.`
      });
    }
  }
  return out;
}
