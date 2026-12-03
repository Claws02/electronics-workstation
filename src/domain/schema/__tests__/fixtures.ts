import type { CategorySchema } from "../types";

/** Minimal valid schema used as the base for mutation tests. Not real component data. */
export function validFixture(overrides: Partial<CategorySchema> = {}): CategorySchema {
  return {
    id: "test-widget",
    version: "1.0.0",
    status: "active",
    label: "Test widget",
    family: "other",
    description: "Fixture schema for validator tests.",
    legacyCategoryAliases: ["Widget"],
    changelog: [{ version: "1.0.0", date: "2026-12-03", summary: "Fixture." }],
    parameters: [
      {
        key: "v_supply",
        label: "Supply voltage",
        dataType: "quantity",
        dimension: "voltage",
        canonicalUnit: "V",
        allowedQualifiers: ["rec_min", "rec_max", "abs_max"],
        definition: "Supply voltage range from the recommended operating conditions.",
        requiredness: "required",
        level: "simple",
        comparison: "window_covers"
      },
      {
        key: "mode",
        label: "Mode",
        dataType: "enum",
        options: [
          { value: "fast", label: "Fast" },
          { value: "slow", label: "Slow" }
        ],
        definition: "Operating mode selected by the widget configuration pin.",
        requiredness: "optional",
        level: "simple",
        comparison: "match"
      }
    ],
    ...overrides
  };
}

/** Returns a fixture whose first parameter is patched. */
export function withParam(patch: Record<string, unknown>, index = 0): CategorySchema {
  const base = validFixture();
  const params = [...base.parameters];
  params[index] = { ...params[index], ...patch } as unknown as CategorySchema["parameters"][number];
  return { ...base, parameters: params };
}
