import { describe, expect, it } from "vitest";
import { compareSemver, createSchemaRegistry, SchemaRegistryError } from "../registry";
import type { CategorySchema } from "../types";
import { validFixture } from "./fixtures";

const version = (v: string, status: CategorySchema["status"] = "active", extra: Partial<CategorySchema> = {}) =>
  validFixture({ version: v, status, changelog: [{ version: v, date: "2026-12-03", summary: "x" }], ...extra });

describe("compareSemver", () => {
  it("orders numerically, not lexically", () => {
    expect(compareSemver("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareSemver("2.0.0", "10.0.0")).toBeLessThan(0);
    expect(compareSemver("1.2.3", "1.2.3")).toBe(0);
  });
});

describe("createSchemaRegistry", () => {
  it("keeps every version and resolves latest and exact versions", () => {
    const reg = createSchemaRegistry([version("1.10.0"), version("1.2.0"), version("1.9.1")]);
    expect(reg.versions("test-widget").map((s) => s.version)).toEqual(["1.2.0", "1.9.1", "1.10.0"]);
    expect(reg.latest("test-widget")?.version).toBe("1.10.0");
    expect(reg.get("test-widget", "1.2.0")?.version).toBe("1.2.0");
    expect(reg.get("test-widget", "3.0.0")).toBeUndefined();
    expect(reg.latest("nope")).toBeUndefined();
  });

  it("skips deprecated versions for latest, but falls back when all are deprecated", () => {
    const reg = createSchemaRegistry([version("1.0.0"), version("2.0.0", "deprecated")]);
    expect(reg.latest("test-widget")?.version).toBe("1.0.0");
    const allDeprecated = createSchemaRegistry([version("1.0.0", "deprecated"), version("2.0.0", "deprecated")]);
    expect(allDeprecated.latest("test-widget")?.version).toBe("2.0.0");
  });

  it("looks up parameters by latest or pinned version", () => {
    const v2 = version("2.0.0");
    const v2params = v2.parameters.map((p) => (p.key === "mode" ? { ...p, label: "Mode v2" } : p));
    const reg = createSchemaRegistry([version("1.0.0"), { ...v2, parameters: v2params }]);
    expect(reg.parameter("test-widget", "mode")?.label).toBe("Mode v2");
    expect(reg.parameter("test-widget", "mode", "1.0.0")?.label).toBe("Mode");
    expect(reg.parameter("test-widget", "missing")).toBeUndefined();
  });

  it("resolves legacy free-text categories case-insensitively", () => {
    const reg = createSchemaRegistry([version("1.0.0")]);
    expect(reg.resolveLegacyCategory("  widget ")?.id).toBe("test-widget");
    expect(reg.resolveLegacyCategory("Gadget")).toBeUndefined();
  });

  it("rejects invalid schemas with the collected issues", () => {
    try {
      createSchemaRegistry([validFixture({ version: "bad" })]);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(SchemaRegistryError);
      expect((e as SchemaRegistryError).issues.map((i) => i.code)).toContain("invalid_version");
    }
  });

  it("rejects duplicate id@version", () => {
    expect(() => createSchemaRegistry([version("1.0.0"), version("1.0.0")])).toThrow(/duplicate_schema_version/);
  });

  it("rejects a legacy alias claimed by two categories", () => {
    const other = validFixture({ id: "other-widget" });
    expect(() => createSchemaRegistry([validFixture(), other])).toThrow(/alias_conflict/);
  });

  it("rejects a category changing family between versions", () => {
    expect(() => createSchemaRegistry([version("1.0.0"), version("2.0.0", "active", { family: "sensor" })])).toThrow(/family_changed/);
  });

  it("freezes registered schemas so they cannot be mutated at runtime", () => {
    const reg = createSchemaRegistry([version("1.0.0")]);
    const schema = reg.latest("test-widget")!;
    expect(Object.isFrozen(schema)).toBe(true);
    expect(Object.isFrozen(schema.parameters[0])).toBe(true);
    expect(() => {
      (schema.parameters[0] as { label: string }).label = "hacked";
    }).toThrow(TypeError);
  });
});
