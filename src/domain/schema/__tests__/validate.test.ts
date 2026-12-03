import { describe, expect, it } from "vitest";
import { validateCategorySchema } from "../validate";
import type { CategorySchema } from "../types";
import { validFixture, withParam } from "./fixtures";

const codes = (schema: CategorySchema) => validateCategorySchema(schema).filter((i) => i.severity === "error").map((i) => i.code);

describe("validateCategorySchema", () => {
  it("accepts a well-formed schema with no issues", () => {
    expect(validateCategorySchema(validFixture())).toEqual([]);
  });

  describe("schema-level checks", () => {
    it.each([
      ["invalid_schema_id", { id: "Test_Widget" }],
      ["invalid_version", { version: "1.0" }],
      ["invalid_status", { status: "published" as never }],
      ["missing_label", { label: " " }],
      ["missing_description", { description: "" }],
      ["invalid_family", { family: "gizmos" as never }],
      ["missing_changelog", { changelog: [] }],
      ["changelog_missing_current_version", { changelog: [{ version: "0.9.0", date: "2026-01-01", summary: "old" }] }],
      ["invalid_changelog_date", { changelog: [{ version: "1.0.0", date: "Dec 3", summary: "x" }] }],
      ["duplicate_alias", { legacyCategoryAliases: ["Widget", "widget "] }],
      ["no_parameters", { parameters: [] }]
    ] as const)("reports %s", (code, overrides) => {
      expect(codes(validFixture(overrides as Partial<CategorySchema>))).toContain(code);
    });

    it("requires at least one required parameter", () => {
      expect(codes(withParam({ requiredness: "optional" }))).toContain("no_required_parameters");
    });

    it("rejects duplicate parameter keys", () => {
      const base = validFixture();
      expect(codes({ ...base, parameters: [...base.parameters, base.parameters[0]] })).toContain("duplicate_parameter_key");
    });
  });

  describe("parameter checks", () => {
    it.each([
      ["invalid_parameter_key", { key: "vSupply" }],
      ["qualifier_in_key", { key: "v_supply_max" }],
      ["qualifier_in_key", { key: "voltage_rated" }],
      ["missing_parameter_label", { label: "" }],
      ["definition_too_short", { definition: "Supply voltage." }],
      ["invalid_requiredness", { requiredness: "mandatory" }],
      ["invalid_level", { level: "novice" }],
      ["invalid_data_type", { dataType: "float" }],
      ["unknown_condition", { conditions: ["t_a", "moon_phase"] }],
      ["duplicate_condition", { conditions: ["t_a", "t_a"] }]
    ])("reports %s for %j", (code, patch) => {
      expect(codes(withParam(patch))).toContain(code);
    });

    it("rejects comparison semantics that do not fit the data type", () => {
      expect(codes(withParam({ comparison: "match" }))).toContain("incompatible_comparison"); // float equality
      expect(codes(withParam({ comparison: "at_least" }, 1))).toContain("incompatible_comparison"); // enum ordering
      expect(codes(withParam({ comparison: "includes" }, 1))).toContain("incompatible_comparison");
    });
  });

  describe("quantity checks (dimension, unit, qualifiers)", () => {
    it("rejects an unknown dimension", () => {
      expect(codes(withParam({ dimension: "voltage_ish" }))).toContain("unknown_dimension");
    });

    it("rejects a canonical unit that does not belong to the dimension", () => {
      expect(codes(withParam({ canonicalUnit: "mV" }))).toContain("canonical_unit_mismatch");
      expect(codes(withParam({ canonicalUnit: "A" }))).toContain("canonical_unit_mismatch");
    });

    it("rejects missing, unknown, or duplicate qualifiers", () => {
      expect(codes(withParam({ allowedQualifiers: [] }))).toContain("missing_qualifiers");
      expect(codes(withParam({ allowedQualifiers: ["rec_min", "rec_max", "guaranteed"] }))).toContain("unknown_qualifier");
      expect(codes(withParam({ allowedQualifiers: ["rec_min", "rec_max", "rec_max"] }))).toContain("duplicate_qualifier");
    });

    it("requires a matching lower/upper pair for window_covers", () => {
      expect(codes(withParam({ allowedQualifiers: ["rec_min", "max"] }))).toContain("window_needs_range");
      expect(codes(withParam({ allowedQualifiers: ["min", "max"] }))).not.toContain("window_needs_range");
    });

    it("refuses absolute-max-only constraints without a derating policy", () => {
      const absOnly = { allowedQualifiers: ["abs_max"], comparison: "at_least" };
      expect(codes(withParam(absOnly))).toContain("limit_without_derating");
      expect(codes(withParam({ ...absOnly, deratingPolicy: "Keep 20% margin below the rating." }))).not.toContain("limit_without_derating");
      // `rated` is a rating too.
      expect(codes(withParam({ allowedQualifiers: ["rated"], comparison: "at_least" }))).toContain("limit_without_derating");
      // Informational use of a limit needs no policy.
      expect(codes(withParam({ allowedQualifiers: ["abs_max"], comparison: "informational" }))).not.toContain("limit_without_derating");
      // A guaranteed value alongside the limit means evaluation has a non-limit basis.
      expect(codes(withParam({ allowedQualifiers: ["abs_max", "max"], comparison: "at_least" }))).not.toContain("limit_without_derating");
    });

    it("validates integer and plausible-range declarations", () => {
      expect(codes(withParam({ integer: true }))).toContain("integer_requires_count");
      expect(codes(withParam({ plausibleRange: { min: 10, max: 1 } }))).toContain("invalid_plausible_range");
      expect(codes(withParam({ plausibleRange: { min: 10, max: 10 } }))).toContain("invalid_plausible_range");
      expect(codes(withParam({ plausibleRange: { max: Number.POSITIVE_INFINITY } }))).toContain("invalid_plausible_range");
      expect(codes(withParam({ plausibleRange: { min: 0, max: 100 } }))).toEqual([]);
    });
  });

  describe("non-quantity checks", () => {
    it("rejects quantity-only fields on choice parameters", () => {
      expect(codes(withParam({ canonicalUnit: "V" }, 1))).toContain("field_not_applicable");
      expect(codes(withParam({ allowedQualifiers: ["typ"] }, 1))).toContain("field_not_applicable");
    });

    it("rejects options on non-choice parameters", () => {
      expect(codes(withParam({ options: [{ value: "a", label: "A" }] }))).toContain("field_not_applicable");
    });

    it("validates choice options", () => {
      expect(codes(withParam({ options: [] }, 1))).toContain("missing_options");
      expect(codes(withParam({ options: [{ value: "Fast Mode", label: "Fast" }] }, 1))).toContain("invalid_option_value");
      expect(codes(withParam({ options: [{ value: "fast", label: "" }] }, 1))).toContain("missing_option_label");
      expect(codes(withParam({ options: [{ value: "fast", label: "A" }, { value: "fast", label: "B" }] }, 1))).toContain("duplicate_option");
      expect(codes(withParam({ dataType: "ordinal", comparison: "at_least", options: [{ value: "a", label: "A" }] }, 1))).toContain(
        "ordinal_needs_two_options"
      );
    });

    it("allows ordering comparisons on ordinal parameters", () => {
      expect(codes(withParam({ dataType: "ordinal", comparison: "at_least" }, 1))).toEqual([]);
    });

    it("warns (not errors) when a non-quantity parameter declares a derating policy", () => {
      const issues = validateCategorySchema(withParam({ deratingPolicy: "n/a" }, 1));
      expect(issues.map((i) => [i.severity, i.code])).toEqual([["warning", "derating_not_applicable"]]);
    });
  });

  it("survives malformed input without throwing", () => {
    expect(() => validateCategorySchema(null as never)).not.toThrow();
    expect(() => validateCategorySchema({ parameters: [null, 42] } as never)).not.toThrow();
    expect(codes(null as never)).toContain("schema_not_object");
  });

  it("reports paths that locate the problem", () => {
    const [issue] = validateCategorySchema(withParam({ canonicalUnit: "mV" }));
    expect(issue.path).toBe("test-widget@1.0.0/parameters/v_supply/canonicalUnit");
  });
});
