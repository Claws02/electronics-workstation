import type { SchemaRegistry } from "./schema/registry";
import { summarizeSpec } from "./specs";
import type { ComponentRecord } from "./types";

export interface ComparisonRow {
  key: string;
  label: string;
  values: Array<{ componentId: string; text?: string; confidence?: string }>;
}

/**
 * Side-by-side rows in schema order. A missing value stays visible as
 * `text: undefined` instead of being dropped.
 */
export function buildComparison(components: readonly ComponentRecord[], registry: SchemaRegistry): ComparisonRow[] {
  const rows = new Map<string, ComparisonRow>();
  for (const c of components) {
    const schema = registry.get(c.categoryId, c.schemaVersion) ?? registry.latest(c.categoryId);
    for (const param of schema?.parameters ?? []) {
      if (!c.specifications[param.key]?.length) continue;
      if (!rows.has(param.key)) rows.set(param.key, { key: param.key, label: param.label, values: [] });
    }
  }
  for (const row of rows.values()) {
    row.values = components.map((c) => {
      const schema = registry.get(c.categoryId, c.schemaVersion) ?? registry.latest(c.categoryId);
      const param = schema?.parameters.find((p) => p.key === row.key);
      const vals = c.specifications[row.key] ?? [];
      return param && vals.length ? { componentId: c.id, text: summarizeSpec(param, vals), confidence: vals[0].confidence } : { componentId: c.id };
    });
  }
  return [...rows.values()];
}
