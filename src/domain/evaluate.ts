import { getCondition } from "./schema/conditions";
import type { Qualifier } from "./schema/qualifiers";
import type { CategorySchema, ParameterDefinition, QuantityParameter } from "./schema/types";
import type { CandidateEvaluation, CheckStatus, ComponentRecord, Requirement, RequirementEvaluation, SpecValue } from "./types";
import { formatQuantity, formatRangeQuantity } from "./units/format";

/**
 * Schema-driven requirement evaluation (Phase 1 / Task C).
 *
 * Rules (see docs/ARCHITECTURE.md):
 * - Missing data is UNKNOWN, never PASS.
 * - Typical-only values give WARNING at best: they are not guaranteed.
 * - Absolute maximum ratings are stress limits, not design targets: a requirement
 *   must sit at least ABS_LIMIT_MARGIN below one to PASS; closer is WARNING.
 * - Operating-range checks use recommended operating conditions first; ranges
 *   known only from absolute limits give WARNING at best.
 * - A value measured under conditions that differ from the design's is WARNING.
 * - Equality at a boundary passes (limits are inclusive).
 */

/** Minimum headroom below an absolute-maximum rating for a PASS (20%). */
export const ABS_LIMIT_MARGIN = 0.2;
/** Default allowed deviation for target comparisons, in percent. */
export const DEFAULT_TARGET_TOLERANCE_PCT = 10;
/** Relative difference above which a test condition counts as different from the design's. */
const CONDITION_MISMATCH = 0.05;
/** Fixed (nominal) values match a required edge within this fraction. */
const NOMINAL_MATCH = 0.01;
const EPS = 1e-9;

const SEVERITY: Record<CheckStatus, number> = { not_applicable: 0, pass: 1, warning: 2, unknown: 3, fail: 4 };
const worst = (...s: CheckStatus[]): CheckStatus => s.reduce((a, b) => (SEVERITY[b] > SEVERITY[a] ? b : a), "pass" as CheckStatus);

const geq = (a: number, b: number) => a >= b - EPS * Math.max(1, Math.abs(b));
const leq = (a: number, b: number) => a <= b + EPS * Math.max(1, Math.abs(b));

interface Verdict {
  status: CheckStatus;
  explanation: string;
  used: SpecValue[];
  notes: string[];
}

type Tier = "guaranteed" | "rating" | "limit" | "typical" | "spread";

/** Ordered qualifier preference per one-sided comparison. Earlier entries are more trustworthy for that check. */
function oneSidedOrder(direction: "at_least" | "at_most", param: QuantityParameter): Array<[Qualifier, Tier]> {
  const hasMin = param.allowedQualifiers.includes("min");
  const hasMax = param.allowedQualifiers.includes("max");
  if (direction === "at_least") {
    return [
      ["min", "guaranteed"],
      ["rated", "rating"],
      ["nominal", "guaranteed"],
      // Without a min qualifier, "max" is the capability itself (max clock, full-scale range).
      ...(hasMin ? [] : ([["max", "guaranteed"]] as Array<[Qualifier, Tier]>)),
      ["rec_max", "guaranteed"],
      ["abs_max", "limit"],
      ["typ", "typical"],
      ...(hasMin ? ([["max", "spread"]] as Array<[Qualifier, Tier]>) : [])
    ];
  }
  return [
    ["max", "guaranteed"],
    ["rec_max", "guaranteed"],
    ["rated", "rating"],
    ["nominal", "guaranteed"],
    ["typ", "typical"],
    ...(hasMax ? ([["min", "spread"]] as Array<[Qualifier, Tier]>) : [["min", "guaranteed"]] as Array<[Qualifier, Tier]>)
  ];
}

function fmt(param: QuantityParameter, value: number, unit?: string): string {
  return formatQuantity(value, param.dimension, { unit });
}

function conditionLabel(key: string): string {
  return getCondition(key)?.label ?? key;
}

/** Choose among several values of one qualifier: the one measured closest to the design's conditions, else the most conservative. */
function pick(values: SpecValue[], conservative: "low" | "high", req: Requirement): SpecValue {
  if (values.length === 1) return values[0];
  const design = req.conditions;
  if (design && Object.keys(design).length) {
    const mismatch = (sv: SpecValue) =>
      Object.entries(design).reduce((sum, [k, want]) => {
        const got = sv.conditions?.[k];
        return sum + (got === undefined ? 1 : Math.min(1, Math.abs(got - want) / Math.max(Math.abs(want), EPS)));
      }, 0);
    return [...values].sort((a, b) => mismatch(a) - mismatch(b))[0];
  }
  return [...values].sort((a, b) => (conservative === "low" ? (a.value as number) - (b.value as number) : (b.value as number) - (a.value as number)))[0];
}

/** Notes and downgrades from test conditions. */
function conditionChecks(param: ParameterDefinition, used: SpecValue[], req: Requirement): { status: CheckStatus; notes: string[] } {
  const notes: string[] = [];
  let status: CheckStatus = "pass";
  for (const sv of used) {
    const declared = param.conditions ?? [];
    if (declared.length && (!sv.conditions || Object.keys(sv.conditions).length === 0)) {
      notes.push(`Test conditions not on file (the datasheet should state ${declared.map(conditionLabel).join(", ")}). The number may not apply to your design.`);
    }
    for (const [key, want] of Object.entries(req.conditions ?? {})) {
      const got = sv.conditions?.[key];
      if (got === undefined) continue;
      if (Math.abs(got - want) > CONDITION_MISMATCH * Math.max(Math.abs(want), EPS)) {
        const def = getCondition(key);
        const show = (n: number) => (def ? formatQuantity(n, def.dimension) : String(n));
        notes.push(`Measured at ${conditionLabel(key)} = ${show(got)}, but your design uses ${show(want)}.`);
        status = "warning";
      }
    }
  }
  return { status, notes: [...new Set(notes)] };
}

function oneSided(param: QuantityParameter, req: Requirement, values: readonly SpecValue[], direction: "at_least" | "at_most"): Verdict {
  const need = req.value;
  if (need === undefined) return { status: "not_applicable", explanation: "No target value set.", used: [], notes: [] };
  const needText = fmt(param, need, req.unit);
  for (const [qual, tier] of oneSidedOrder(direction, param)) {
    const matching = values.filter((sv) => sv.qualifier === qual && typeof sv.value === "number");
    if (!matching.length) continue;
    const sv = pick(matching, direction === "at_least" ? "low" : "high", req);
    const actual = sv.value as number;
    const actualText = `${fmt(param, actual, req.unit)}${qual === "nominal" ? "" : ` (${qualWord(qual)})`}`;
    const meets = direction === "at_least" ? geq(actual, need) : leq(actual, need);
    const cmp = direction === "at_least" ? "at least" : "at most";
    const notes: string[] = [];
    if ((tier === "rating" || tier === "limit") && param.deratingPolicy) notes.push(`Derating: ${param.deratingPolicy}`);

    switch (tier) {
      case "guaranteed":
      case "rating":
        return {
          status: meets ? "pass" : "fail",
          explanation: meets ? `${actualText} meets the need of ${cmp} ${needText}.` : `${actualText} does not reach the need of ${cmp} ${needText}.`,
          used: [sv], notes
        };
      case "limit": {
        if (!meets) return { status: "fail", explanation: `You need ${needText}, beyond the absolute maximum of ${actualText}.`, used: [sv], notes };
        const headroom = 1 - need / actual;
        const pct = Math.round(headroom * 100);
        if (headroom + EPS < ABS_LIMIT_MARGIN) {
          return { status: "warning", explanation: `${needText} is only ${pct}% below the absolute maximum of ${actualText}. Absolute maximums are stress limits, not design targets: keep at least ${ABS_LIMIT_MARGIN * 100}% margin.`, used: [sv], notes };
        }
        return { status: "pass", explanation: `${needText} is ${pct}% below the absolute maximum of ${actualText} (at least ${ABS_LIMIT_MARGIN * 100}% margin).`, used: [sv], notes };
      }
      case "typical":
        return meets
          ? { status: "warning", explanation: `Only a typical value is on file (${actualText}). Typical values are not guaranteed; check the guaranteed limit in the datasheet.`, used: [sv], notes }
          : { status: "fail", explanation: `Even the typical value (${actualText}) misses ${cmp} ${needText}.`, used: [sv], notes };
      case "spread":
        return meets
          ? { status: "warning", explanation: `Only the ${qualWord(qual)} is on file (${actualText}); the worst case may be ${direction === "at_least" ? "lower" : "higher"}. Check the guaranteed ${direction === "at_least" ? "minimum" : "maximum"}.`, used: [sv], notes }
          : { status: "fail", explanation: `Even the ${qualWord(qual)} (${actualText}) misses ${cmp} ${needText}.`, used: [sv], notes };
    }
  }
  return unknown(param);
}

function qualWord(q: Qualifier): string {
  return { min: "min", typ: "typical", max: "max", rec_min: "recommended min", rec_max: "recommended max", abs_min: "absolute min", abs_max: "absolute max", rated: "rated", nominal: "nominal" }[q];
}

function unknown(param: ParameterDefinition): Verdict {
  return { status: "unknown", explanation: `No ${param.label.toLowerCase()} on file. Missing data is not a pass: check the datasheet.`, used: [], notes: [] };
}

type EdgeTier = "guaranteed" | "nominal" | "limit";

function windowCovers(param: QuantityParameter, req: Requirement, values: readonly SpecValue[]): Verdict {
  if (req.min === undefined && req.max === undefined) return { status: "not_applicable", explanation: "No range set.", used: [], notes: [] };
  const lowerOrder: Array<[Qualifier, EdgeTier]> = [["rec_min", "guaranteed"], ["min", "guaranteed"], ["nominal", "nominal"], ["abs_min", "limit"]];
  const upperOrder: Array<[Qualifier, EdgeTier]> = [["rec_max", "guaranteed"], ["max", "guaranteed"], ["nominal", "nominal"], ["abs_max", "limit"]];
  const used: SpecValue[] = [];
  const parts: string[] = [];
  const statuses: CheckStatus[] = [];
  const notes: string[] = [];

  const edge = (side: "lower" | "upper", need: number) => {
    const order = side === "lower" ? lowerOrder : upperOrder;
    const needText = fmt(param, need, req.unit);
    for (const [qual, tier] of order) {
      const matching = values.filter((sv) => sv.qualifier === qual && typeof sv.value === "number");
      if (!matching.length) continue;
      // Conservative: the highest stated lower edge, the lowest stated upper edge.
      const sv = pick(matching, side === "lower" ? "high" : "low", req);
      const actual = sv.value as number;
      const actualText = fmt(param, actual, req.unit);
      if (!used.includes(sv)) used.push(sv);
      if (tier === "nominal") {
        const ok = Math.abs(need - actual) <= NOMINAL_MATCH * Math.max(Math.abs(actual), EPS);
        statuses.push(ok ? "pass" : "fail");
        parts.push(ok ? `Fixed at ${actualText}, which matches ${needText}.` : `Fixed at ${actualText}, so it cannot reach ${needText}.`);
        return;
      }
      const ok = side === "lower" ? leq(actual, need) : geq(actual, need);
      const word = side === "lower" ? "lowest" : "highest";
      if (!ok) {
        statuses.push("fail");
        parts.push(`Your ${word} point (${needText}) is outside the part's ${qualWord(qual)} of ${actualText}.`);
      } else if (tier === "limit") {
        statuses.push("warning");
        parts.push(`Only an ${qualWord(qual)} rating (${actualText}) is on file for the ${side} end. That's a stress limit, not an operating range.`);
        if (param.deratingPolicy) notes.push(`Derating: ${param.deratingPolicy}`);
      } else {
        statuses.push("pass");
        parts.push(`${side === "lower" ? "Works down to" : "Works up to"} ${actualText} (${qualWord(qual)}), covering ${needText}.`);
      }
      return;
    }
    statuses.push("unknown");
    parts.push(`No ${side} operating limit on file.`);
  };

  if (req.min !== undefined) edge("lower", req.min);
  if (req.max !== undefined) edge("upper", req.max);
  return { status: worst(...statuses), explanation: parts.join(" "), used, notes };
}

function target(param: QuantityParameter, req: Requirement, values: readonly SpecValue[]): Verdict {
  const want = req.value;
  if (want === undefined) return { status: "not_applicable", explanation: "No target set.", used: [], notes: [] };
  const tol = (req.tolerancePct ?? DEFAULT_TARGET_TOLERANCE_PCT) / 100;
  const wantText = `${fmt(param, want, req.unit)} ±${Math.round(tol * 100)}%`;
  const point = (qual: Qualifier) => values.find((sv) => sv.qualifier === qual && typeof sv.value === "number");
  for (const qual of ["nominal", "typ"] as const) {
    const sv = point(qual);
    if (!sv) continue;
    const actual = sv.value as number;
    const within = Math.abs(actual - want) <= tol * Math.max(Math.abs(want), EPS) + EPS;
    const text = `${fmt(param, actual, req.unit)}${qual === "typ" ? " (typical)" : ""}`;
    if (!within) return { status: "fail", explanation: `${text} is outside ${wantText}.`, used: [sv], notes: [] };
    return qual === "typ"
      ? { status: "warning", explanation: `${text} is within ${wantText}, but only as a typical value.`, used: [sv], notes: [] }
      : { status: "pass", explanation: `${text} is within ${wantText}.`, used: [sv], notes: [] };
  }
  for (const [lo, hi] of [["rec_min", "rec_max"], ["min", "max"]] as const) {
    const a = point(lo);
    const b = point(hi);
    if (!a || !b) continue;
    const covers = leq(a.value as number, want) && geq(b.value as number, want);
    const range = formatRangeQuantity(a.value as number, b.value as number, param.dimension, { unit: req.unit });
    return covers
      ? { status: "pass", explanation: `Adjustable over ${range}, which includes ${fmt(param, want, req.unit)}.`, used: [a, b], notes: [] }
      : { status: "fail", explanation: `Adjustable over ${range}, which does not include ${fmt(param, want, req.unit)}.`, used: [a, b], notes: [] };
  }
  return unknown(param);
}

function choice(param: ParameterDefinition, req: Requirement, values: readonly SpecValue[]): Verdict {
  const sv = values[0];
  if (!sv) return unknown(param);
  const label = (v: string) => ("options" in param ? param.options.find((o) => o.value === v)?.label : undefined) ?? v;
  if (param.comparison === "includes") {
    const have = Array.isArray(sv.value) ? (sv.value as readonly string[]) : [];
    const want = req.options ?? [];
    if (!want.length) return { status: "not_applicable", explanation: "Nothing selected.", used: [], notes: [] };
    const missing = want.filter((w) => !have.includes(w));
    return missing.length
      ? { status: "fail", explanation: `Missing ${missing.map(label).join(", ")} (has ${have.map(label).join(", ") || "none"}).`, used: [sv], notes: [] }
      : { status: "pass", explanation: `Has ${want.map(label).join(", ")}.`, used: [sv], notes: [] };
  }
  if (param.comparison === "flag" || param.dataType === "boolean") {
    const want = req.flag ?? true;
    if (typeof sv.value !== "boolean") return unknown(param);
    return sv.value === want
      ? { status: "pass", explanation: want ? "Yes." : "No, as required.", used: [sv], notes: [] }
      : { status: "fail", explanation: want ? `Not ${param.label.toLowerCase()}.` : `Is ${param.label.toLowerCase()}, which you excluded.`, used: [sv], notes: [] };
  }
  // match
  const want = req.options ?? [];
  if (!want.length) return { status: "not_applicable", explanation: "Nothing selected.", used: [], notes: [] };
  const v = String(sv.value);
  return want.includes(v)
    ? { status: "pass", explanation: `${label(v)}, as required.`, used: [sv], notes: [] }
    : { status: "fail", explanation: `${label(v)}; you need ${want.map(label).join(" or ")}.`, used: [sv], notes: [] };
}

export function evaluateRequirement(component: ComponentRecord, requirement: Requirement, schema: CategorySchema): RequirementEvaluation {
  const param = schema.parameters.find((p) => p.key === requirement.paramKey);
  const base = { paramKey: requirement.paramKey, requirement };
  if (!param || component.categoryId !== schema.id) {
    return { ...base, label: param?.label ?? requirement.paramKey, status: "not_applicable", used: [], notes: [], explanation: "This requirement does not apply to this kind of part." };
  }
  const values = component.specifications[param.key] ?? [];
  let verdict: Verdict;
  if (param.comparison === "informational") {
    verdict = { status: "not_applicable", explanation: "Shown for information; not used as a filter.", used: [], notes: [] };
  } else if (param.dataType === "quantity") {
    if (!values.length) verdict = unknown(param);
    else if (param.comparison === "at_least" || param.comparison === "at_most") verdict = oneSided(param, requirement, values, param.comparison);
    else if (param.comparison === "window_covers") verdict = windowCovers(param, requirement, values);
    else if (param.comparison === "target") verdict = target(param, requirement, values);
    else verdict = { status: "not_applicable", explanation: `Comparison '${param.comparison}' does not apply to a number.`, used: [], notes: [] };
  } else {
    verdict = choice(param, requirement, values);
  }

  if (verdict.used.length && (verdict.status === "pass" || verdict.status === "warning")) {
    const c = conditionChecks(param, verdict.used, requirement);
    verdict = { ...verdict, status: worst(verdict.status, c.status), notes: [...c.notes, ...verdict.notes] };
  }
  return { ...base, label: param.label, status: verdict.status, used: verdict.used, explanation: verdict.explanation, notes: verdict.notes };
}

/** Extra per-candidate checks computed outside the requirement model (e.g. a thermal estimate). */
export type CandidateCheck = (component: ComponentRecord) => RequirementEvaluation[];

export function evaluateCandidate(
  component: ComponentRecord,
  requirements: readonly Requirement[],
  schema: CategorySchema,
  completenessPct?: number,
  extraChecks?: CandidateCheck
): CandidateEvaluation {
  const evaluations = [...requirements.map((r) => evaluateRequirement(component, r, schema)), ...(extraChecks?.(component) ?? [])];
  const applicable = evaluations.filter((e) => e.status !== "not_applicable");
  const required = applicable.filter((e) => e.requirement.required);
  const has = (s: CheckStatus) => required.some((e) => e.status === s);

  const totalWeight = applicable.reduce((sum, e) => sum + Math.max(0, e.requirement.weight), 0) || 1;
  const earned = applicable.reduce((sum, e) => sum + Math.max(0, e.requirement.weight) * (e.status === "pass" ? 1 : e.status === "warning" ? 0.5 : 0), 0);
  const score = Math.round((earned / totalWeight) * 100);

  let status: CandidateEvaluation["status"] = "qualified";
  if (has("fail")) status = "disqualified";
  else if (has("unknown")) status = "insufficient-data";
  else if (has("warning") || component.lifecycle !== "active") status = "conditional";

  const warnings: string[] = [];
  if (has("unknown")) warnings.push("One or more must-have requirements cannot be checked because data is missing.");
  if (component.lifecycle !== "active") warnings.push(`Lifecycle status is '${component.lifecycle}'. Confirm current manufacturer status.`);
  if (completenessPct !== undefined && completenessPct < 50) warnings.push("Low data completeness: verify the datasheet and fill missing specifications.");
  if (Object.values(component.specifications).some((vals) => vals.some((v) => v.confidence === "unverified"))) {
    warnings.push("This record contains unverified demonstration values.");
  }
  return { component, score, status, evaluations, warnings };
}

export function rankCandidates(
  components: readonly ComponentRecord[],
  requirements: readonly Requirement[],
  schema: CategorySchema,
  completenessOf?: (c: ComponentRecord) => number,
  extraChecks?: CandidateCheck
): CandidateEvaluation[] {
  const rank = { qualified: 0, conditional: 1, "insufficient-data": 2, disqualified: 3 };
  return components
    .filter((c) => c.categoryId === schema.id)
    .map((c) => evaluateCandidate(c, requirements, schema, completenessOf?.(c), extraChecks))
    .sort((a, b) => rank[a.status] - rank[b.status] || b.score - a.score);
}
