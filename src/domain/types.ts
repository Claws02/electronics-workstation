import type { Qualifier } from "./schema/qualifiers";

/**
 * Canonical domain model.
 *
 * Design rule: store source facts separately from normalized engineering values.
 * Do not let an LLM invent or silently overwrite manufacturer specifications.
 */

/** Runtime list of families, so category schemas can be validated against it. */
export const COMPONENT_FAMILIES = [
  "semiconductor",
  "passive",
  "power",
  "embedded-computing",
  "sensor",
  "electromechanical",
  "interconnect",
  "protection",
  "rf-wireless",
  "display-opto",
  "thermal",
  "test-measurement",
  "pcb-material",
  "other"
] as const;

export type ComponentFamily = (typeof COMPONENT_FAMILIES)[number];

export type LifecycleStatus =
  | "active"
  | "not-recommended-for-new-design"
  | "obsolete"
  | "unknown";

export type DataConfidence = "manufacturer-verified" | "distributor-listed" | "community" | "inferred" | "user-entered" | "unverified";

export type SpecPrimitive = number | string | boolean | readonly string[];

/**
 * One stated value of one parameter (Task B contract).
 *
 * A parameter can carry several SpecValues: min/typ/max of the same quantity, or
 * the same qualifier under different test conditions. They are never collapsed.
 */
export interface SpecValue {
  /**
   * Canonical value used for comparison: a number in the parameter's canonical
   * unit (see units/dimensions.ts), an enum value, a boolean, or enum-set members.
   */
  value: SpecPrimitive;
  /** What kind of number this is (min / typ / max / rec_* / abs_* / rated / nominal). Required for quantities. */
  qualifier?: Qualifier;
  /** Unit symbol the source used, for display only. */
  unit?: string;
  /** The value exactly as the source wrote it, e.g. "4.5 V". Never used for arithmetic. */
  source: string;
  /** Test / operating conditions in canonical units, keyed by condition key (schema/conditions.ts). */
  conditions?: Record<string, number>;
  /** Conditions as written, e.g. "VGS = 10 V, TJ = 25 °C". */
  conditionText?: string;
  /** SourceRecord id that supports this value. */
  sourceId?: string;
  confidence: DataConfidence;
  note?: string;
}

export interface SourceRecord {
  id: string;
  sourceType: "datasheet" | "manufacturer-page" | "distributor" | "application-note" | "pcn" | "errata" | "research" | "manual" | "other";
  publisher: string;
  title: string;
  url?: string;
  documentRevision?: string;
  publishedAt?: string;
  retrievedAt: string;
  notes?: string;
}

export interface ComponentRecord {
  id: string;
  manufacturer: string;
  manufacturerPartNumber: string;
  name: string;
  family: ComponentFamily;
  /** Category schema id, e.g. "dc-dc-converter". */
  categoryId: string;
  /** Schema version the specifications were written against. */
  schemaVersion: string;
  description: string;
  /** Parameter key (schema) → stated values. */
  specifications: Record<string, readonly SpecValue[]>;
  lifecycle: LifecycleStatus;
  package?: string;
  mounting?: "SMD" | "through-hole" | "panel" | "chassis" | "module" | "other";
  datasheetUrl?: string;
  productUrl?: string;
  sources: SourceRecord[];
  lastVerifiedAt: string;
  tags: string[];
}

/**
 * A design requirement against one schema parameter. Numbers are canonical.
 * How it is compared comes from the parameter's comparison semantics.
 */
export interface Requirement {
  paramKey: string;
  /** at_least / at_most / target. */
  value?: number;
  /** window_covers: the range the part's operating range must contain. */
  min?: number;
  max?: number;
  /** target: allowed deviation in percent (default 10). */
  tolerancePct?: number;
  /** match: acceptable values; includes: members that must all be present. */
  options?: readonly string[];
  /** Boolean match / flag. */
  flag?: boolean;
  /** Unit the user works in for this field (display and bare-number default). */
  unit?: string;
  /** The design's own operating conditions (canonical), used to spot mismatched test conditions. */
  conditions?: Record<string, number>;
  required: boolean;
  weight: number;
  rationale?: string;
  origin: "template" | "user" | "design";
}

export type CheckStatus = "pass" | "warning" | "fail" | "unknown" | "not_applicable";

export interface RequirementEvaluation {
  paramKey: string;
  label: string;
  status: CheckStatus;
  requirement: Requirement;
  /** The stated values the verdict was based on. */
  used: readonly SpecValue[];
  explanation: string;
  /** Caveats that do not change the verdict (missing test conditions, derating policy). */
  notes: string[];
}

export interface CandidateEvaluation {
  component: ComponentRecord;
  score: number;
  status: "qualified" | "conditional" | "disqualified" | "insufficient-data";
  evaluations: RequirementEvaluation[];
  warnings: string[];
}
