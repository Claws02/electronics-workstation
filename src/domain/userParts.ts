import type { Qualifier } from "./schema/qualifiers";
import type { SchemaRegistry } from "./schema/registry";
import type { CategorySchema, ParameterDefinition, QuantityParameter } from "./schema/types";
import { RecordError, buildRecord, q, v, type SpecInput } from "./specs";
import type { ComponentRecord, DataConfidence } from "./types";

/**
 * Parts the user enters from a datasheet. Stored as the text they typed and
 * rebuilt through the same schema validation as the seed records, so a stored
 * entry can never bypass unit or qualifier checks.
 */

export type UserSpec = { text: string; qualifier: Qualifier } | { value: string | boolean | string[] };

export interface UserPartInput {
  id: string;
  categoryId: string;
  manufacturer: string;
  manufacturerPartNumber: string;
  datasheetUrl: string;
  package?: string;
  specs: Record<string, UserSpec[]>;
  createdAt: string;
  updatedAt: string;
}

export const USER_PART_TAG = "entered-by-you";
export const USER_CONFIDENCE: DataConfidence = "user-entered";

export function isUserPart(c: ComponentRecord): boolean {
  return c.tags.includes(USER_PART_TAG);
}

export function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s.trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export type BuildResult = { ok: true; record: ComponentRecord } | { ok: false; errors: string[] };

export function buildUserPart(input: UserPartInput, registry: SchemaRegistry): BuildResult {
  const errors: string[] = [];
  if (!input.manufacturer.trim()) errors.push("Manufacturer is required.");
  if (!input.manufacturerPartNumber.trim()) errors.push("Part number is required.");
  if (!isHttpUrl(input.datasheetUrl)) errors.push("Datasheet link must be a web address (https://…), so every value has a source.");
  const schema = registry.latest(input.categoryId);
  if (!schema) errors.push(`Unknown category '${input.categoryId}'.`);
  const specs: Record<string, SpecInput[]> = {};
  for (const [key, list] of Object.entries(input.specs)) {
    const kept = list.filter((s) => ("text" in s ? s.text.trim() !== "" : Array.isArray(s.value) ? s.value.length > 0 : s.value !== ""));
    if (kept.length) specs[key] = kept.map((s) => ("text" in s ? q(s.text, s.qualifier) : v(s.value)));
  }
  if (errors.length || !schema) return { ok: false, errors };
  const sourceId = `src-${input.id}`;
  try {
    const record = buildRecord({
      id: input.id,
      manufacturer: input.manufacturer.trim(),
      manufacturerPartNumber: input.manufacturerPartNumber.trim(),
      name: `${input.manufacturerPartNumber.trim()} ${schema.label.split(" / ")[0].toLowerCase()}`,
      categoryId: input.categoryId,
      description: "Entered from the datasheet by you.",
      lifecycle: "unknown",
      package: input.package?.trim() || undefined,
      datasheetUrl: input.datasheetUrl.trim(),
      sources: [{ id: sourceId, sourceType: "datasheet", publisher: input.manufacturer.trim(), title: `${input.manufacturerPartNumber.trim()} datasheet (values entered by you)`, url: input.datasheetUrl.trim(), retrievedAt: input.updatedAt }],
      lastVerifiedAt: input.updatedAt,
      tags: [USER_PART_TAG],
      confidence: USER_CONFIDENCE,
      sourceId,
      specs
    }, registry);
    return { ok: true, record };
  } catch (e) {
    if (e instanceof RecordError) return { ok: false, errors: e.message.split("\n").slice(1).map((l) => l.trim()).filter(Boolean) };
    throw e;
  }
}

/** How a parameter is entered on the form. */
export type FieldLayout =
  | { kind: "range"; low: Qualifier; high: Qualifier; label: string }
  | { kind: "single"; qualifiers: Qualifier[] }
  | { kind: "choice" }
  | { kind: "multi" }
  | { kind: "boolean" }
  | { kind: "text" };

const SINGLE_ORDER: Qualifier[] = ["rated", "nominal", "max", "min", "typ", "rec_max", "rec_min", "abs_max", "abs_min"];

export function fieldLayout(param: ParameterDefinition): FieldLayout {
  if (param.dataType === "quantity") {
    const has = (q: Qualifier) => param.allowedQualifiers.includes(q);
    if (param.comparison === "window_covers" && has("rec_min") && has("rec_max")) return { kind: "range", low: "rec_min", high: "rec_max", label: "Recommended operating range" };
    if (param.comparison === "window_covers" && has("abs_min") && has("abs_max")) return { kind: "range", low: "abs_min", high: "abs_max", label: "Absolute maximum ratings" };
    return { kind: "single", qualifiers: SINGLE_ORDER.filter(has) };
  }
  if (param.dataType === "enum" || param.dataType === "ordinal") return { kind: "choice" };
  if (param.dataType === "enum_set") return { kind: "multi" };
  if (param.dataType === "boolean") return { kind: "boolean" };
  return { kind: "text" };
}

/**
 * Parameters offered on the entry form: everything a check can use at the
 * simple and engineering levels, required ones first. Package is a record field.
 */
export function formParameters(schema: CategorySchema): ParameterDefinition[] {
  const rank = { required: 0, recommended: 1, optional: 2 };
  return schema.parameters
    .filter((p) => p.level !== "expert" && p.key !== "package" && p.comparison !== "informational")
    .sort((a, b) => rank[a.requiredness] - rank[b.requiredness]);
}

export function isQuantity(p: ParameterDefinition): p is QuantityParameter {
  return p.dataType === "quantity";
}
