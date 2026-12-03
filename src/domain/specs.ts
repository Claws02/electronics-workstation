import { getCondition } from "./schema/conditions";
import { QUALIFIERS, type Qualifier } from "./schema/qualifiers";
import type { SchemaRegistry } from "./schema/registry";
import type { CategorySchema, ParameterDefinition, QuantityParameter } from "./schema/types";
import type { ComponentRecord, DataConfidence, SpecValue } from "./types";
import { formatQuantity, formatRangeQuantity } from "./units/format";
import { parseQuantity } from "./units/parse";

/**
 * Building, validating and summarizing component records against category
 * schemas. Records are authored with source text ("4.5 V") and resolved to
 * canonical values here, so a typo or a wrong-dimension unit fails loudly.
 */

export type SpecInput =
  | { kind: "quantity"; text: string; qualifier: Qualifier; conditions?: Record<string, string>; conditionText?: string; note?: string }
  | { kind: "value"; value: string | boolean | readonly string[]; note?: string };

/** A quantity as written in the source, e.g. q("4.5 V", "rec_min"). */
export const q = (text: string, qualifier: Qualifier, conditions?: Record<string, string>, note?: string): SpecInput =>
  ({ kind: "quantity", text, qualifier, conditions, note });

/** A non-quantity value: enum value, enum-set members, boolean or text. */
export const v = (value: string | boolean | readonly string[], note?: string): SpecInput => ({ kind: "value", value, note });

export type RecordInput = Omit<ComponentRecord, "specifications" | "schemaVersion" | "family"> & {
  specs: Record<string, SpecInput[]>;
  confidence: DataConfidence;
  sourceId?: string;
};

export class RecordError extends Error {
  constructor(id: string, problems: string[]) {
    super(`Record ${id} is invalid:\n  ${problems.join("\n  ")}`);
    this.name = "RecordError";
  }
}

function resolveInput(param: ParameterDefinition, input: SpecInput, confidence: DataConfidence, sourceId: string | undefined, problems: string[]): SpecValue | undefined {
  const where = param.key;
  if (param.dataType === "quantity") {
    if (input.kind !== "quantity") { problems.push(`${where}: quantity parameter needs q("value unit", qualifier).`); return undefined; }
    const parsed = parseQuantity(input.text, { dimension: param.dimension, plausible: param.plausibleRange });
    if (!parsed.ok) { problems.push(`${where}: ${parsed.error}`); return undefined; }
    const conditions: Record<string, number> = {};
    for (const [key, text] of Object.entries(input.conditions ?? {})) {
      const def = getCondition(key);
      if (!def) { problems.push(`${where}: unknown condition '${key}'.`); continue; }
      const c = parseQuantity(text, { dimension: def.dimension });
      if (!c.ok) { problems.push(`${where}: condition ${key}: ${c.error}`); continue; }
      conditions[key] = c.value;
    }
    const hasConditions = Object.keys(conditions).length > 0;
    return {
      value: parsed.value,
      qualifier: input.qualifier,
      unit: parsed.unit,
      source: input.text,
      conditions: hasConditions ? conditions : undefined,
      conditionText: input.conditionText ?? (hasConditions ? Object.entries(input.conditions!).map(([k, t]) => `${k.toUpperCase()} = ${t}`).join(", ") : undefined),
      sourceId,
      confidence,
      note: input.note
    };
  }
  if (input.kind !== "value") { problems.push(`${where}: ${param.dataType} parameter needs v(...).`); return undefined; }
  const value = input.value;
  const display = Array.isArray(value) ? value.join(", ") : String(value);
  return { value, source: display, sourceId, confidence, note: input.note };
}

/** Resolve a record authored with source text into canonical SpecValues. Throws RecordError on any problem. */
export function buildRecord(input: RecordInput, registry: SchemaRegistry): ComponentRecord {
  const schema = registry.latest(input.categoryId);
  if (!schema) throw new RecordError(input.id, [`unknown category '${input.categoryId}'`]);
  const problems: string[] = [];
  const specifications: Record<string, SpecValue[]> = {};
  for (const [key, inputs] of Object.entries(input.specs)) {
    const param = schema.parameters.find((p) => p.key === key);
    if (!param) { problems.push(`${key}: not a parameter of ${schema.id}@${schema.version}.`); continue; }
    specifications[key] = inputs.flatMap((i) => resolveInput(param, i, input.confidence, input.sourceId, problems) ?? []);
  }
  const { specs: _specs, confidence: _c, sourceId: _s, ...rest } = input;
  const record: ComponentRecord = { ...rest, family: schema.family, schemaVersion: schema.version, specifications };
  problems.push(...validateRecord(record, schema));
  if (problems.length) throw new RecordError(input.id, problems);
  return record;
}

/** Structural checks of a record against its schema. Returns human-readable problems (empty when valid). */
export function validateRecord(record: ComponentRecord, schema: CategorySchema): string[] {
  const problems: string[] = [];
  if (record.categoryId !== schema.id) problems.push(`categoryId '${record.categoryId}' does not match schema '${schema.id}'.`);
  for (const [key, values] of Object.entries(record.specifications)) {
    const param = schema.parameters.find((p) => p.key === key);
    if (!param) { problems.push(`${key}: not a parameter of ${schema.id}.`); continue; }
    for (const sv of values) {
      switch (param.dataType) {
        case "quantity":
          if (typeof sv.value !== "number" || !Number.isFinite(sv.value)) problems.push(`${key}: value must be a finite number.`);
          else {
            if (!sv.qualifier) problems.push(`${key}: quantity values need a qualifier.`);
            else if (!param.allowedQualifiers.includes(sv.qualifier)) problems.push(`${key}: qualifier '${sv.qualifier}' not allowed (allowed: ${param.allowedQualifiers.join(", ")}).`);
            const r = param.plausibleRange;
            if (r && ((r.min !== undefined && sv.value < r.min) || (r.max !== undefined && sv.value > r.max))) problems.push(`${key}: ${sv.source} is outside the plausible range; check the unit.`);
            if (param.integer && !Number.isInteger(sv.value)) problems.push(`${key}: must be a whole number.`);
          }
          break;
        case "enum":
        case "ordinal":
          if (typeof sv.value !== "string" || !param.options.some((o) => o.value === sv.value)) problems.push(`${key}: '${String(sv.value)}' is not an allowed option.`);
          break;
        case "enum_set":
          if (!Array.isArray(sv.value)) problems.push(`${key}: needs a list of options.`);
          else for (const m of sv.value) if (!param.options.some((o) => o.value === m)) problems.push(`${key}: '${m}' is not an allowed option.`);
          break;
        case "boolean":
          if (typeof sv.value !== "boolean") problems.push(`${key}: must be true or false.`);
          break;
        case "text":
          if (typeof sv.value !== "string") problems.push(`${key}: must be text.`);
          break;
      }
    }
  }
  return problems;
}

/**
 * Share of the schema's required + recommended parameters that the record states,
 * 0–100. Required parameters count double.
 */
export function completeness(record: ComponentRecord, schema: CategorySchema): number {
  let total = 0;
  let have = 0;
  for (const p of schema.parameters) {
    if (p.requiredness === "optional") continue;
    const w = p.requiredness === "required" ? 2 : 1;
    total += w;
    if (record.specifications[p.key]?.length) have += w;
  }
  return total ? Math.round((have / total) * 100) : 0;
}

export const QUALIFIER_SHORT: Record<Qualifier, string> = {
  min: "min", typ: "typ", max: "max", rec_min: "rec. min", rec_max: "rec. max",
  abs_min: "abs. min", abs_max: "abs. max", rated: "rated", nominal: ""
};

export function qualifierHelp(q: Qualifier): string {
  return QUALIFIERS[q].description;
}

function fmt(param: QuantityParameter, sv: SpecValue): string {
  return formatQuantity(sv.value as number, param.dimension, { unit: sv.unit });
}

/** One-line human summary of a parameter's stated values, e.g. "4.5–60 V recommended". */
export function summarizeSpec(param: ParameterDefinition, values: readonly SpecValue[]): string {
  if (!values.length) return "—";
  if (param.dataType === "quantity") {
    const parts: string[] = [];
    const by = (q: Qualifier) => values.filter((v) => v.qualifier === q);
    const used = new Set<SpecValue>();
    const pair = (lo: Qualifier, hi: Qualifier, label: string) => {
      const [a, b] = [by(lo), by(hi)];
      if (a.length === 1 && b.length === 1) {
        parts.push(`${formatRangeQuantity(a[0].value as number, b[0].value as number, param.dimension, { unit: b[0].unit })}${label ? ` ${label}` : ""}`);
        used.add(a[0]); used.add(b[0]);
      }
    };
    pair("rec_min", "rec_max", "recommended");
    pair("abs_min", "abs_max", "abs. max");
    pair("min", "max", "");
    for (const sv of values) {
      if (used.has(sv)) continue;
      const tag = sv.qualifier ? QUALIFIER_SHORT[sv.qualifier] : "";
      parts.push(`${fmt(param, sv)}${tag ? ` ${tag}` : ""}${sv.conditionText ? ` @ ${sv.conditionText}` : ""}`);
    }
    return parts.join(" · ");
  }
  const sv = values[0];
  if (param.dataType === "boolean") return sv.value ? "Yes" : "No";
  if (param.dataType === "enum" || param.dataType === "ordinal") return param.options.find((o) => o.value === sv.value)?.label ?? String(sv.value);
  if (param.dataType === "enum_set" && Array.isArray(sv.value)) return sv.value.map((m) => param.options.find((o) => o.value === m)?.label ?? m).join(", ");
  return String(sv.value);
}
