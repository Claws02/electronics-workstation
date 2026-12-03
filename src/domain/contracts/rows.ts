import type { SelectionDecision } from "../design/decisions";
import type { Project } from "../design/projects";
import { fingerprint } from "../schema/fingerprint";
import type { CategorySchema } from "../schema/types";
import type { ComponentRecord, Requirement, SourceRecord } from "../types";
import { isUserPart } from "../userParts";

/**
 * Database-ready contracts (Phase 1 / Task D).
 *
 * Row shapes mirror db/migrations/0001_initial.sql column for column. The
 * mappers turn the app's in-memory model into rows; tests insert them into a
 * real (in-memory) PostgreSQL to prove the model fits the schema. The Phase 2.5
 * backend imports device backups through the same mappers.
 */

export const CONTRACT_VERSION = "1.0.0";
/** Identifies the evaluation rules that produced a verdict (bump when evaluate.ts semantics change). */
export const ENGINE_VERSION = "phase1-2026.12";

type Json = unknown;

export interface CategorySchemaRow { id: string; version: string; status: string; label: string; family: string; description: string; fingerprint: string; definition: Json }
export interface ParameterDefinitionRow {
  category_id: string; schema_version: string; key: string; label: string; data_type: string; dimension: string | null; canonical_unit: string | null;
  comparison: string; requiredness: string; level: string; allowed_qualifiers: string[]; conditions: string[]; options: Json | null;
  plausible_min: number | null; plausible_max: number | null; derating_policy: string | null;
}
export interface SourceDocumentRow { id: string; source_type: string; publisher: string; title: string; url: string | null; document_revision: string | null; published_at: string | null; retrieved_at: string; notes: string | null }
export interface ComponentRow {
  id: string; manufacturer: string; mpn: string; name: string; family: string; category_id: string; schema_version: string; description: string;
  package: string | null; mounting: string | null; lifecycle: string; datasheet_url: string | null; product_url: string | null; origin: "sample" | "user-entered" | "ingested"; tags: string[];
}
export interface SpecFactRow {
  component_id: string; category_id: string; schema_version: string; parameter_key: string; qualifier: string | null;
  value_num: number | null; value_text: string | null; value_bool: boolean | null; value_set: string[] | null;
  unit_as_written: string | null; source_text: string; conditions: Json; condition_text: string | null; source_id: string | null; confidence: string; note: string | null;
}
export interface ProjectRow { id: string; name: string; idea: string; architecture_id: string | null; notes: Json; power_rails: Json; created_at: string; updated_at: string }
export interface ProjectRequirementRow {
  project_id: string | null; subsystem_id: string | null; category_id: string; parameter_key: string; value_num: number | null; min_num: number | null; max_num: number | null;
  tolerance_pct: number | null; options: string[] | null; flag: boolean | null; unit: string | null; conditions: Json; required: boolean; weight: number; rationale: string | null; origin: string;
}
export interface ShortlistEntryRow { project_id: string; subsystem_id: string; component_id: string; added_at: string }
export interface SelectionDecisionRow {
  id: string; project_id: string; subsystem_id: string; component_id: string | null; component_label: string; category_id: string; schema_version: string;
  note: string; verdict: string; score: number; requirements_snapshot: Json; engine_version: string; decided_at: string; superseded_at: string | null;
}
export interface RuleResultRow { decision_id: string; component_id: string | null; parameter_key: string; label: string; status: string; explanation: string; engine_version: string; evaluated_at: string }

/** Columns stored as jsonb (serialize with JSON.stringify); everything else maps directly. */
export const JSONB_COLUMNS: Record<string, readonly string[]> = {
  category_schema: ["definition"],
  parameter_definition: ["options"],
  spec_fact: ["conditions"],
  project: ["notes", "power_rails"],
  project_requirement: ["conditions"],
  selection_decision: ["requirements_snapshot"],
  distributor_offer: ["price_breaks"],
  extracted_fact: ["proposed_value"],
  rule_definition: ["logic"]
};

export function schemaRows(schema: CategorySchema): { schema: CategorySchemaRow; parameters: ParameterDefinitionRow[] } {
  return {
    schema: { id: schema.id, version: schema.version, status: schema.status, label: schema.label, family: schema.family, description: schema.description, fingerprint: fingerprint(schema), definition: schema },
    parameters: schema.parameters.map((p) => ({
      category_id: schema.id,
      schema_version: schema.version,
      key: p.key,
      label: p.label,
      data_type: p.dataType,
      dimension: p.dataType === "quantity" ? p.dimension : null,
      canonical_unit: p.dataType === "quantity" ? p.canonicalUnit : null,
      comparison: p.comparison,
      requiredness: p.requiredness,
      level: p.level,
      allowed_qualifiers: p.dataType === "quantity" ? [...p.allowedQualifiers] : [],
      conditions: [...(p.conditions ?? [])],
      options: "options" in p ? p.options : null,
      plausible_min: p.dataType === "quantity" ? p.plausibleRange?.min ?? null : null,
      plausible_max: p.dataType === "quantity" ? p.plausibleRange?.max ?? null : null,
      derating_policy: p.deratingPolicy ?? null
    }))
  };
}

export function sourceRow(s: SourceRecord): SourceDocumentRow {
  return { id: s.id, source_type: s.sourceType, publisher: s.publisher, title: s.title, url: s.url ?? null, document_revision: s.documentRevision ?? null, published_at: s.publishedAt ?? null, retrieved_at: s.retrievedAt, notes: s.notes ?? null };
}

export function componentRows(c: ComponentRecord): { component: ComponentRow; facts: SpecFactRow[]; sources: SourceDocumentRow[] } {
  const facts: SpecFactRow[] = [];
  for (const [key, values] of Object.entries(c.specifications)) {
    for (const sv of values) {
      const v = sv.value;
      facts.push({
        component_id: c.id,
        category_id: c.categoryId,
        schema_version: c.schemaVersion,
        parameter_key: key,
        qualifier: typeof v === "number" ? sv.qualifier ?? null : null,
        value_num: typeof v === "number" ? v : null,
        value_text: typeof v === "string" ? v : null,
        value_bool: typeof v === "boolean" ? v : null,
        value_set: Array.isArray(v) ? [...(v as readonly string[])] : null,
        unit_as_written: sv.unit ?? null,
        source_text: sv.source,
        conditions: sv.conditions ?? {},
        condition_text: sv.conditionText ?? null,
        source_id: sv.sourceId ?? null,
        confidence: sv.confidence,
        note: sv.note ?? null
      });
    }
  }
  return {
    component: {
      id: c.id, manufacturer: c.manufacturer, mpn: c.manufacturerPartNumber, name: c.name, family: c.family, category_id: c.categoryId, schema_version: c.schemaVersion,
      description: c.description, package: c.package ?? null, mounting: c.mounting ?? null, lifecycle: c.lifecycle, datasheet_url: c.datasheetUrl ?? null, product_url: c.productUrl ?? null,
      origin: isUserPart(c) ? "user-entered" : "sample", tags: [...c.tags]
    },
    facts,
    sources: c.sources.map(sourceRow)
  };
}

export function requirementRow(r: Requirement, categoryId: string, projectId: string | null, subsystemId: string | null): ProjectRequirementRow {
  return {
    project_id: projectId, subsystem_id: subsystemId, category_id: categoryId, parameter_key: r.paramKey,
    value_num: r.value ?? null, min_num: r.min ?? null, max_num: r.max ?? null, tolerance_pct: r.tolerancePct ?? null,
    options: r.options ? [...r.options] : null, flag: r.flag ?? null, unit: r.unit ?? null, conditions: r.conditions ?? {},
    required: r.required, weight: r.weight, rationale: r.rationale ?? null, origin: r.origin
  };
}

export function decisionRows(projectId: string, d: SelectionDecision): { decision: SelectionDecisionRow; results: RuleResultRow[] } {
  return {
    decision: {
      id: d.id, project_id: projectId, subsystem_id: d.subsystemId, component_id: d.componentId, component_label: d.componentLabel, category_id: d.categoryId,
      schema_version: d.schemaVersion, note: d.note, verdict: d.verdict, score: d.score, requirements_snapshot: d.requirements, engine_version: ENGINE_VERSION,
      decided_at: d.decidedAt, superseded_at: null
    },
    results: d.checks.map((c) => ({
      decision_id: d.id, component_id: d.componentId, parameter_key: c.paramKey, label: c.label, status: c.status, explanation: c.explanation,
      engine_version: ENGINE_VERSION, evaluated_at: d.decidedAt
    }))
  };
}

export function projectRows(p: Project): { project: ProjectRow; shortlist: ShortlistEntryRow[]; decisions: Array<ReturnType<typeof decisionRows>> } {
  return {
    project: { id: p.id, name: p.name, idea: p.idea, architecture_id: p.architectureId ?? null, notes: p.notes, power_rails: p.powerRails, created_at: p.createdAt, updated_at: p.updatedAt },
    shortlist: p.shortlist.map((e) => ({ project_id: p.id, subsystem_id: e.subsystemId, component_id: e.componentId, added_at: e.addedAt })),
    decisions: Object.values(p.decisions ?? {}).map((d) => decisionRows(p.id, d))
  };
}

/** Device-level per-category requirement edits (no project). */
export function deviceRequirementRows(categoryRequirements: Record<string, Requirement[]>): ProjectRequirementRow[] {
  return Object.entries(categoryRequirements).flatMap(([categoryId, list]) => list.map((r) => requirementRow(r, categoryId, null, null)));
}
