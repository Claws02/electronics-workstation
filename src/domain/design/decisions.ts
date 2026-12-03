import { evaluateCandidate, type CandidateCheck } from "../evaluate";
import type { CategorySchema } from "../schema/types";
import type { CandidateEvaluation, CheckStatus, ComponentRecord, Requirement } from "../types";
import type { Project } from "./projects";

/**
 * Selection decisions: "for this building block we chose this part, because…".
 * A decision stores a snapshot of the requirements and the verdict at the time,
 * so later data or requirement changes cannot rewrite why it was made.
 */

export interface DecisionCheck {
  paramKey: string;
  label: string;
  status: CheckStatus;
  explanation: string;
}

export interface SelectionDecision {
  id: string;
  subsystemId: string;
  componentId: string;
  /** "Texas Instruments TPS54360", frozen in case the part is later edited or deleted. */
  componentLabel: string;
  categoryId: string;
  schemaVersion: string;
  note: string;
  decidedAt: string;
  requirements: Requirement[];
  verdict: CandidateEvaluation["status"];
  score: number;
  checks: DecisionCheck[];
}

export function makeDecision(args: {
  id: string;
  subsystemId: string;
  component: ComponentRecord;
  requirements: readonly Requirement[];
  schema: CategorySchema;
  extraChecks?: CandidateCheck;
  note: string;
  now?: string;
}): SelectionDecision {
  const e = evaluateCandidate(args.component, args.requirements, args.schema, undefined, args.extraChecks);
  return {
    id: args.id,
    subsystemId: args.subsystemId,
    componentId: args.component.id,
    componentLabel: `${args.component.manufacturer} ${args.component.manufacturerPartNumber}`,
    categoryId: args.component.categoryId,
    schemaVersion: args.component.schemaVersion,
    note: args.note.trim(),
    decidedAt: args.now ?? new Date().toISOString(),
    requirements: args.requirements.map((r) => ({ ...r })),
    verdict: e.status,
    score: e.score,
    checks: e.evaluations.map((x) => ({ paramKey: x.paramKey, label: x.label, status: x.status, explanation: x.explanation }))
  };
}

export function setDecision(project: Project, decision: SelectionDecision): Project {
  return { ...project, decisions: { ...project.decisions, [decision.subsystemId]: decision } };
}

export function clearDecision(project: Project, subsystemId: string): Project {
  const decisions = { ...project.decisions };
  delete decisions[subsystemId];
  return { ...project, decisions };
}

export interface DecisionDrift {
  changed: boolean;
  /** Plain-language differences between the snapshot and today's evaluation. */
  changes: string[];
}

const VERDICT_TEXT: Record<CandidateEvaluation["status"], string> = {
  qualified: "meets requirements",
  conditional: "check conditions",
  disqualified: "fails a requirement",
  "insufficient-data": "missing data"
};

/** What changed since the decision was made (requirements, part data or rules). */
export function decisionDrift(decision: SelectionDecision, current: CandidateEvaluation | undefined): DecisionDrift {
  if (!current) return { changed: true, changes: ["The chosen part is no longer in the catalog on this device."] };
  const changes: string[] = [];
  if (current.status !== decision.verdict) changes.push(`Verdict was “${VERDICT_TEXT[decision.verdict]}”, now “${VERDICT_TEXT[current.status]}”.`);
  const before = new Map(decision.checks.map((c) => [c.paramKey, c]));
  for (const now of current.evaluations) {
    const then = before.get(now.paramKey);
    if (!then) changes.push(`New check: ${now.label} (${now.status.replace("_", " ")}).`);
    else if (then.status !== now.status) changes.push(`${now.label}: ${then.status.replace("_", " ")} → ${now.status.replace("_", " ")}.`);
    before.delete(now.paramKey);
  }
  for (const gone of before.values()) changes.push(`Check no longer applied: ${gone.label}.`);
  return { changed: changes.length > 0, changes };
}
