import type {
  CandidateEvaluation,
  ComponentRecord,
  ComponentRequirement,
  EngineeringValue,
  RequirementEvaluation
} from "./types";

function numericValue(value?: EngineeringValue): number | undefined {
  return typeof value?.value === "number" ? value.value : undefined;
}

function evaluateRequirement(
  component: ComponentRecord,
  requirement: ComponentRequirement
): RequirementEvaluation {
  const actual = component.specifications[requirement.key];
  if (!actual) {
    return {
      key: requirement.key,
      label: requirement.label,
      status: "unknown",
      actual,
      requirement,
      explanation: "No normalized value is available. Missing data is not a pass."
    };
  }

  if (requirement.operator === "preferred") {
    return {
      key: requirement.key,
      label: requirement.label,
      status: "preference",
      actual,
      requirement,
      explanation: "Preference recorded; ranking logic can reward a closer match once a target is defined."
    };
  }

  if (requirement.operator === "eq") {
    const pass = actual.value === requirement.value;
    return {
      key: requirement.key,
      label: requirement.label,
      status: pass ? "pass" : "fail",
      actual,
      requirement,
      explanation: pass ? "Exact value matches." : `Actual value ${String(actual.value)} does not equal ${String(requirement.value)}.`
    };
  }

  const actualNumber = numericValue(actual);
  if (actualNumber === undefined) {
    return {
      key: requirement.key,
      label: requirement.label,
      status: "unknown",
      actual,
      requirement,
      explanation: "The stored value is not numeric, so this numeric constraint cannot be evaluated."
    };
  }

  let pass = false;
  if (requirement.operator === "gte") pass = actualNumber >= (requirement.value as number);
  if (requirement.operator === "lte") pass = actualNumber <= (requirement.value as number);
  if (requirement.operator === "range") {
    pass = actualNumber >= (requirement.min ?? -Infinity) &&
      actualNumber <= (requirement.max ?? Infinity);
  }

  return {
    key: requirement.key,
    label: requirement.label,
    status: pass ? "pass" : "fail",
    actual,
    requirement,
    explanation: pass
      ? `Actual ${actual.display ?? `${actualNumber} ${actual.unit ?? ""}`} meets the constraint.`
      : `Actual ${actual.display ?? `${actualNumber} ${actual.unit ?? ""}`} does not meet the constraint.`
  };
}

export function evaluateCandidate(
  component: ComponentRecord,
  requirements: ComponentRequirement[]
): CandidateEvaluation {
  const evaluations = requirements.map((r) => evaluateRequirement(component, r));
  const required = evaluations.filter((e) => e.requirement.required);
  const failedRequired = required.filter((e) => e.status === "fail");
  const unknownRequired = required.filter((e) => e.status === "unknown");
  const passedRequired = required.filter((e) => e.status === "pass");

  const totalWeight = requirements.reduce((sum, r) => sum + Math.max(0, r.weight), 0) || 1;
  const earnedWeight = evaluations.reduce((sum, e) => {
    if (e.status === "pass") return sum + Math.max(0, e.requirement.weight);
    if (e.status === "preference") return sum + Math.max(0, e.requirement.weight) * 0.5;
    return sum;
  }, 0);

  const score = Math.round((earnedWeight / totalWeight) * 100);
  let status: CandidateEvaluation["status"] = "qualified";
  if (failedRequired.length > 0) status = "disqualified";
  else if (unknownRequired.length > 0) status = "insufficient-data";
  else if (passedRequired.length < required.length || component.lifecycle !== "active") status = "conditional";

  const warnings: string[] = [];
  if (unknownRequired.length) warnings.push("One or more mandatory requirements cannot be evaluated because data is missing.");
  if (component.lifecycle !== "active") warnings.push(`Lifecycle status is '${component.lifecycle}'. Confirm current manufacturer status.`);
  if (component.dataCompleteness < 70) warnings.push("Low data completeness: verify the datasheet and fill missing specifications.");
  if (component.specifications && Object.values(component.specifications).some(v => v.confidence === "unverified")) {
    warnings.push("This seed record contains unverified demonstration values.");
  }

  return { component, score, status, evaluations, warnings };
}

export function rankCandidates(
  components: ComponentRecord[],
  requirements: ComponentRequirement[]
): CandidateEvaluation[] {
  const rank = { qualified: 0, conditional: 1, "insufficient-data": 2, disqualified: 3 };
  return components
    .map((c) => evaluateCandidate(c, requirements))
    .sort((a, b) => rank[a.status] - rank[b.status] || b.score - a.score);
}
