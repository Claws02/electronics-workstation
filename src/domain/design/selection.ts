import type { CandidateCheck } from "../evaluate";
import { requirementsFromDesign, templateRequirements } from "../requirements";
import type { CategorySchema } from "../schema/types";
import type { Requirement } from "../types";
import { sizePowerRail, type PowerRailInputs } from "./powerRail";
import { thermalChecks } from "./thermal";

export interface ActiveRequirements {
  requirements: Requirement[];
  /** Where they came from: a sized design, the user's edits, or the category template. */
  origin: "design" | "edited" | "template";
  extraChecks?: CandidateCheck;
}

/**
 * The requirements a candidate is judged against, in one place for Find parts
 * and for decisions: a sized power rail wins, then the user's edits, then the
 * category template.
 */
export function activeRequirements(schema: CategorySchema, opts: { rail?: PowerRailInputs; edited?: Requirement[] }): ActiveRequirements {
  if (opts.rail && schema.id === "dc-dc-converter") {
    const sized = sizePowerRail(opts.rail);
    if (sized.ok) {
      const rail = opts.rail;
      return { requirements: requirementsFromDesign(schema, sized.requirements), origin: "design", extraChecks: (c) => thermalChecks(c, schema, rail) };
    }
  }
  if (opts.edited) return { requirements: opts.edited, origin: "edited" };
  return { requirements: templateRequirements(schema), origin: "template" };
}
