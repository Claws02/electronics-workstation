import { COMPONENT_FAMILIES } from "../types";
import { DIMENSIONS, isDimensionId } from "../units/dimensions";
import { getCondition } from "./conditions";
import { isLimitQualifier, isQualifier, QUALIFIERS, type Qualifier } from "./qualifiers";
import type {
  CategorySchema,
  ComparisonSemantics,
  ParameterDataType,
  ParameterDefinition,
  SchemaIssue
} from "./types";

/**
 * Structural validation for category schemas.
 *
 * Schemas will eventually be loaded from a database or JSON files, so every
 * check is written defensively against malformed input, not just against what
 * the TypeScript types already prevent.
 */

export const SCHEMA_ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const PARAMETER_KEY_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
export const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Minimum definition length: forces a real sentence rather than a restated label. */
export const MIN_DEFINITION_LENGTH = 25;

/** Key suffixes that encode a qualifier; the qualifier belongs on the value instead. */
const QUALIFIER_SUFFIXES = ["_min", "_max", "_typ", "_nom", "_abs", "_rated"];

const SEMANTICS_BY_TYPE: Record<ParameterDataType, readonly ComparisonSemantics[]> = {
  // Floating-point equality is never meaningful for measured quantities, so no `match`.
  quantity: ["at_least", "at_most", "window_covers", "target", "informational"],
  boolean: ["flag", "match", "informational"],
  enum: ["match", "informational"],
  enum_set: ["includes", "informational"],
  ordinal: ["at_least", "at_most", "match", "informational"],
  text: ["match", "informational"]
};

const STATUSES = ["draft", "active", "deprecated"];
const REQUIREDNESS = ["required", "recommended", "optional"];
const LEVELS = ["simple", "engineering", "expert"];

const isNonEmptyString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

export function validateCategorySchema(schema: CategorySchema): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  const root = `${String(schema?.id)}@${String(schema?.version)}`;
  const err = (code: string, path: string, message: string) =>
    issues.push({ severity: "error", code, path: path ? `${root}/${path}` : root, message });
  const warn = (code: string, path: string, message: string) =>
    issues.push({ severity: "warning", code, path: path ? `${root}/${path}` : root, message });

  if (!schema || typeof schema !== "object") {
    err("schema_not_object", "", "Schema must be an object.");
    return issues;
  }

  if (!isNonEmptyString(schema.id) || !SCHEMA_ID_PATTERN.test(schema.id)) {
    err("invalid_schema_id", "id", `Schema id '${String(schema.id)}' must be kebab-case.`);
  }
  if (!isNonEmptyString(schema.version) || !SEMVER_PATTERN.test(schema.version)) {
    err("invalid_version", "version", `Version '${String(schema.version)}' must be semantic (MAJOR.MINOR.PATCH).`);
  }
  if (!STATUSES.includes(schema.status)) {
    err("invalid_status", "status", `Status '${String(schema.status)}' must be one of ${STATUSES.join(", ")}.`);
  }
  if (!isNonEmptyString(schema.label)) err("missing_label", "label", "Schema label is required.");
  if (!isNonEmptyString(schema.description)) err("missing_description", "description", "Schema description is required.");
  if (!(COMPONENT_FAMILIES as readonly string[]).includes(schema.family)) {
    err("invalid_family", "family", `Family '${String(schema.family)}' is not a known component family.`);
  }

  // Changelog: the current version must be documented.
  if (!Array.isArray(schema.changelog) || schema.changelog.length === 0) {
    err("missing_changelog", "changelog", "Schema must have a changelog.");
  } else {
    schema.changelog.forEach((entry, i) => {
      if (!SEMVER_PATTERN.test(String(entry?.version))) err("invalid_changelog_version", `changelog/${i}`, "Changelog version must be semantic.");
      if (!ISO_DATE_PATTERN.test(String(entry?.date))) err("invalid_changelog_date", `changelog/${i}`, "Changelog date must be YYYY-MM-DD.");
      if (!isNonEmptyString(entry?.summary)) err("missing_changelog_summary", `changelog/${i}`, "Changelog entry needs a summary.");
    });
    if (!schema.changelog.some((entry) => entry?.version === schema.version)) {
      err("changelog_missing_current_version", "changelog", `Changelog has no entry for version ${schema.version}.`);
    }
  }

  // Legacy aliases.
  if (!Array.isArray(schema.legacyCategoryAliases)) {
    err("invalid_aliases", "legacyCategoryAliases", "legacyCategoryAliases must be an array (may be empty).");
  } else {
    const seen = new Set<string>();
    schema.legacyCategoryAliases.forEach((alias, i) => {
      const norm = String(alias).trim().toLowerCase();
      if (!norm) err("empty_alias", `legacyCategoryAliases/${i}`, "Alias must not be empty.");
      if (seen.has(norm)) err("duplicate_alias", `legacyCategoryAliases/${i}`, `Duplicate alias '${alias}'.`);
      seen.add(norm);
    });
  }

  // Parameters.
  if (!Array.isArray(schema.parameters) || schema.parameters.length === 0) {
    err("no_parameters", "parameters", "Schema must define at least one parameter.");
    return issues;
  }

  const keys = new Set<string>();
  schema.parameters.forEach((param, index) => {
    const key = isNonEmptyString(param?.key) ? param.key : `#${index}`;
    if (keys.has(key)) err("duplicate_parameter_key", `parameters/${key}`, `Parameter key '${key}' is defined more than once.`);
    keys.add(key);
    validateParameter(param, `parameters/${key}`, err, warn);
  });

  if (!schema.parameters.some((p) => p?.requiredness === "required")) {
    err("no_required_parameters", "parameters", "Schema must mark at least one parameter as required.");
  }

  return issues;
}

type Reporter = (code: string, path: string, message: string) => void;

function validateParameter(param: ParameterDefinition, path: string, err: Reporter, warn: Reporter): void {
  if (!param || typeof param !== "object") {
    err("parameter_not_object", path, "Parameter must be an object.");
    return;
  }

  if (!isNonEmptyString(param.key) || !PARAMETER_KEY_PATTERN.test(param.key)) {
    err("invalid_parameter_key", `${path}/key`, `Key '${String(param.key)}' must be snake_case.`);
  } else if (QUALIFIER_SUFFIXES.some((suffix) => param.key.endsWith(suffix))) {
    err(
      "qualifier_in_key",
      `${path}/key`,
      `Key '${param.key}' encodes a qualifier. Name the quantity and put min/typ/max/abs/rated on each value.`
    );
  }
  if (!isNonEmptyString(param.label)) err("missing_parameter_label", `${path}/label`, "Parameter label is required.");
  if (!isNonEmptyString(param.definition) || param.definition.trim().length < MIN_DEFINITION_LENGTH) {
    err(
      "definition_too_short",
      `${path}/definition`,
      `Definition must be a plain-language sentence of at least ${MIN_DEFINITION_LENGTH} characters.`
    );
  }
  if (!REQUIREDNESS.includes(param.requiredness)) err("invalid_requiredness", `${path}/requiredness`, `Invalid requiredness '${String(param.requiredness)}'.`);
  if (!LEVELS.includes(param.level)) err("invalid_level", `${path}/level`, `Invalid disclosure level '${String(param.level)}'.`);

  const dataType = param.dataType as ParameterDataType;
  const allowedSemantics = SEMANTICS_BY_TYPE[dataType];
  if (!allowedSemantics) {
    err("invalid_data_type", `${path}/dataType`, `Unknown data type '${String(param.dataType)}'.`);
    return;
  }
  if (!allowedSemantics.includes(param.comparison)) {
    err(
      "incompatible_comparison",
      `${path}/comparison`,
      `Comparison '${String(param.comparison)}' is not valid for ${dataType}; allowed: ${allowedSemantics.join(", ")}.`
    );
  }

  // Conditions must come from the shared vocabulary.
  if (param.conditions !== undefined) {
    if (!Array.isArray(param.conditions)) {
      err("invalid_conditions", `${path}/conditions`, "conditions must be an array of condition keys.");
    } else {
      const seen = new Set<string>();
      param.conditions.forEach((cond) => {
        if (!getCondition(cond)) err("unknown_condition", `${path}/conditions`, `Unknown condition key '${cond}'.`);
        if (seen.has(cond)) err("duplicate_condition", `${path}/conditions`, `Condition '${cond}' listed twice.`);
        seen.add(cond);
      });
    }
  }

  if (param.dataType === "quantity") {
    validateQuantity(param, path, err);
  } else {
    // Non-quantity parameters carry no dimension, unit or qualifiers.
    const raw = param as unknown as Record<string, unknown>;
    for (const field of ["dimension", "canonicalUnit", "allowedQualifiers", "plausibleRange", "integer"]) {
      if (raw[field] !== undefined) err("field_not_applicable", `${path}/${field}`, `'${field}' only applies to quantity parameters.`);
    }
    if (param.deratingPolicy !== undefined) {
      warn("derating_not_applicable", `${path}/deratingPolicy`, "Derating policy only applies to quantity ratings.");
    }
  }

  if (param.dataType === "enum" || param.dataType === "enum_set" || param.dataType === "ordinal") {
    const options = param.options;
    if (!Array.isArray(options) || options.length === 0) {
      err("missing_options", `${path}/options`, "Choice parameters need at least one option.");
    } else {
      if (param.dataType === "ordinal" && options.length < 2) {
        err("ordinal_needs_two_options", `${path}/options`, "Ordinal parameters need at least two ordered options.");
      }
      const seen = new Set<string>();
      options.forEach((opt, i) => {
        if (!isNonEmptyString(opt?.value) || !PARAMETER_KEY_PATTERN.test(opt.value)) {
          err("invalid_option_value", `${path}/options/${i}`, `Option value '${String(opt?.value)}' must be snake_case.`);
        }
        if (!isNonEmptyString(opt?.label)) err("missing_option_label", `${path}/options/${i}`, "Option label is required.");
        if (seen.has(opt?.value)) err("duplicate_option", `${path}/options/${i}`, `Duplicate option '${opt?.value}'.`);
        seen.add(opt?.value);
      });
    }
  } else if ((param as unknown as Record<string, unknown>).options !== undefined) {
    err("field_not_applicable", `${path}/options`, "'options' only applies to enum, enum_set and ordinal parameters.");
  }
}

function validateQuantity(param: Extract<ParameterDefinition, { dataType: "quantity" }>, path: string, err: Reporter): void {
  if (!isDimensionId(param.dimension)) {
    err("unknown_dimension", `${path}/dimension`, `Unknown dimension '${String(param.dimension)}'.`);
  } else if (param.canonicalUnit !== DIMENSIONS[param.dimension].canonicalUnit) {
    err(
      "canonical_unit_mismatch",
      `${path}/canonicalUnit`,
      `Canonical unit '${String(param.canonicalUnit)}' does not match dimension '${param.dimension}' (expected '${DIMENSIONS[param.dimension].canonicalUnit}').`
    );
  }

  if (param.integer && param.dimension !== "count" && param.dimension !== "information") {
    err("integer_requires_count", `${path}/integer`, "Only count or information quantities may be marked integer.");
  }

  const qualifiers = param.allowedQualifiers;
  if (!Array.isArray(qualifiers) || qualifiers.length === 0) {
    err("missing_qualifiers", `${path}/allowedQualifiers`, "Quantity parameters must list allowed qualifiers.");
    return;
  }
  const seen = new Set<string>();
  for (const q of qualifiers) {
    if (!isQualifier(q)) err("unknown_qualifier", `${path}/allowedQualifiers`, `Unknown qualifier '${String(q)}'.`);
    if (seen.has(q)) err("duplicate_qualifier", `${path}/allowedQualifiers`, `Qualifier '${q}' listed twice.`);
    seen.add(q);
  }
  const valid = qualifiers.filter(isQualifier);
  const has = (q: Qualifier) => valid.includes(q);

  // A window check needs both edges of a range of one kind.
  if (param.comparison === "window_covers") {
    const hasPair = (has("rec_min") && has("rec_max")) || (has("min") && has("max")) || (has("abs_min") && has("abs_max"));
    if (!hasPair) {
      err(
        "window_needs_range",
        `${path}/allowedQualifiers`,
        "window_covers needs a matching lower/upper pair: rec_min+rec_max, min+max, or abs_min+abs_max."
      );
    }
  }

  // A constraint that can only be checked against stress limits or ratings must say how to derate.
  const constraining = param.comparison === "at_least" || param.comparison === "at_most" || param.comparison === "window_covers";
  if (constraining && valid.length > 0 && valid.every(isLimitQualifier) && !isNonEmptyString(param.deratingPolicy)) {
    err(
      "limit_without_derating",
      `${path}/deratingPolicy`,
      `Only limit/rating qualifiers (${valid.map((q) => QUALIFIERS[q].label).join(", ")}) are available, so a derating policy is required. Absolute maximums are not design targets.`
    );
  }

  if (param.plausibleRange) {
    const { min, max } = param.plausibleRange;
    if (min !== undefined && !Number.isFinite(min)) err("invalid_plausible_range", `${path}/plausibleRange`, "plausibleRange.min must be finite.");
    if (max !== undefined && !Number.isFinite(max)) err("invalid_plausible_range", `${path}/plausibleRange`, "plausibleRange.max must be finite.");
    if (min !== undefined && max !== undefined && min >= max) {
      err("invalid_plausible_range", `${path}/plausibleRange`, "plausibleRange.min must be less than max.");
    }
  }
}
