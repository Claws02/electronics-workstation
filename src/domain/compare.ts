import type { ComponentRecord } from "./types";

export interface ComparisonRow {
  key: string;
  label: string;
  values: Array<{ componentId: string; value: string; confidence: string }>;
}

export function buildComparison(components: ComponentRecord[]): ComparisonRow[] {
  const keys = new Set<string>();
  components.forEach(c => Object.keys(c.specifications).forEach(k => keys.add(k)));

  return [...keys].sort().map(key => ({
    key,
    label: key.replace(/([A-Z])/g, " $1").replace(/^./, s => s.toUpperCase()),
    values: components.map(component => {
      const spec = component.specifications[key];
      return {
        componentId: component.id,
        value: spec ? `${spec.display ?? spec.value}${spec.unit ? ` ${spec.unit}` : ""}` : "Not specified",
        confidence: spec?.confidence ?? "missing"
      };
    })
  }));
}
