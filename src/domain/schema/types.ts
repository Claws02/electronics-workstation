import type { ComponentFamily } from "../types";
import type { DimensionId } from "../units/dimensions";
import type { Qualifier } from "./qualifiers";

/**
 * Category schema contract (Phase 1 / Task A).
 *
 * A category schema is versioned *data*: it declares which parameters a
 * component of that category can carry and what each one means. It holds no
 * engineering logic. Evaluation (Task C) reads these definitions to decide how
 * a requirement is compared.
 *
 * Every component record also carries a universal identity/provenance contract
 * (manufacturer, MPN, sources, lifecycle; see ../types.ts). Category schemas
 * only describe the category-specific specification parameters.
 */

export type ParameterDataType =
  /** Number with a physical dimension (counts use the `count` dimension). */
  | "quantity"
  | "boolean"
  /** Exactly one value from a fixed list. */
  | "enum"
  /** Any subset of a fixed list (e.g. supported interfaces). */
  | "enum_set"
  /** One value from a list whose order carries meaning (e.g. insulation class A < B < F < H). */
  | "ordinal"
  /** Free text; only exact match or informational use. */
  | "text";

export type Requiredness =
  /** A record of this category cannot be evaluated meaningfully without it. */
  | "required"
  /** Expected on a complete record; its absence lowers data completeness. */
  | "recommended"
  | "optional";

/** Progressive disclosure tier shown in the UI. */
export type DisclosureLevel = "simple" | "engineering" | "expert";

/**
 * How a user requirement is compared against the component value.
 * - at_least: component capability must be >= the requirement (VDS rating, flash size).
 * - at_most: component value must be <= the requirement (RDS(on), quiescent current, mass).
 * - window_covers: the component's operating range must contain the required range (VIN, temperature).
 * - target: closest to a target value, within a tolerance given by the requirement (capacitance, pitch).
 * - match: equality with one of the acceptable values (channel type, topology).
 * - includes: the component's set must contain every required member (interfaces).
 * - flag: a boolean feature that must be true when required (AEC-Q qualification).
 * - informational: shown and compared side by side, never used as a filter.
 */
export type ComparisonSemantics =
  | "at_least"
  | "at_most"
  | "window_covers"
  | "target"
  | "match"
  | "includes"
  | "flag"
  | "informational";

export interface EnumOption {
  /** Stable snake_case value stored on records. */
  value: string;
  label: string;
}

interface ParameterBase {
  /** Stable snake_case key. Never renamed once a schema version is published. */
  key: string;
  label: string;
  /** Conventional datasheet symbol, e.g. "R_DS(on)". */
  symbol?: string;
  /** Plain-language engineering definition for the parameter dictionary and inline help. */
  definition: string;
  requiredness: Requiredness;
  level: DisclosureLevel;
  comparison: ComparisonSemantics;
  /** Condition keys (see conditions.ts) a value must state to be comparable. */
  conditions?: readonly string[];
  /**
   * Required when the parameter is a stress limit or rating (abs_min / abs_max / rated)
   * used as a constraint. States how much margin to apply instead of designing to the limit.
   */
  deratingPolicy?: string;
  /** Interpretation hazards, e.g. "typical only", "varies by pin". */
  notes?: string;
}

export interface QuantityParameter extends ParameterBase {
  dataType: "quantity";
  dimension: DimensionId;
  /** Must equal DIMENSIONS[dimension].canonicalUnit; checked by the validator. */
  canonicalUnit: string;
  allowedQualifiers: readonly Qualifier[];
  /** Values must be whole numbers (counts, positions, pole pairs). */
  integer?: boolean;
  /** Sanity bounds in the canonical unit, used to flag likely unit or extraction errors. */
  plausibleRange?: { min?: number; max?: number };
}

export interface ChoiceParameter extends ParameterBase {
  dataType: "enum" | "enum_set" | "ordinal";
  /** For ordinal parameters, listed from lowest to highest. */
  options: readonly EnumOption[];
}

export interface BooleanParameter extends ParameterBase {
  dataType: "boolean";
}

export interface TextParameter extends ParameterBase {
  dataType: "text";
}

export type ParameterDefinition = QuantityParameter | ChoiceParameter | BooleanParameter | TextParameter;

export type SchemaStatus =
  /** Under development; may still change without a version bump (the lock file is regenerated). */
  | "draft"
  /** Published and immutable: any change requires a new version. */
  | "active"
  /** Published, immutable, superseded; kept so old records and decisions remain reproducible. */
  | "deprecated";

export interface SchemaChangelogEntry {
  version: string;
  date: string;
  summary: string;
}

export interface CategorySchema {
  /** Stable kebab-case category id, e.g. "dc-dc-converter". */
  id: string;
  /** Semantic version MAJOR.MINOR.PATCH. */
  version: string;
  status: SchemaStatus;
  label: string;
  family: ComponentFamily;
  description: string;
  /** Free-text category names used by older records (e.g. "Buck regulator"), for migration. */
  legacyCategoryAliases: readonly string[];
  parameters: readonly ParameterDefinition[];
  changelog: readonly SchemaChangelogEntry[];
}

export type SchemaIssueSeverity = "error" | "warning";

export interface SchemaIssue {
  severity: SchemaIssueSeverity;
  /** Stable machine-readable code, asserted by tests. */
  code: string;
  /** Location, e.g. "mosfet@0.1.0/parameters/r_ds_on/conditions". */
  path: string;
  message: string;
}
