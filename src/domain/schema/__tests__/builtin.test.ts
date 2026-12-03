import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { sampleComponents } from "../../../data/sampleComponents";
import { DIMENSIONS } from "../../units/dimensions";
import { BUILTIN_SCHEMAS, schemaRegistry, validateCategorySchema } from "..";
import { dictionaryFileName, renderDictionaryIndex, renderSchemaDictionary } from "../dictionary";
import { buildLock } from "../lock";
import { isLimitQualifier } from "../qualifiers";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const SYNC_HINT = "Run `npm run schemas:sync` and commit the result.";

describe("built-in category schemas", () => {
  it("provides the seven Phase 1 categories", () => {
    expect([...schemaRegistry.ids()].sort()).toEqual(
      ["capacitor", "connector", "dc-dc-converter", "imu", "microcontroller", "mosfet", "motor"].sort()
    );
  });

  it.each(BUILTIN_SCHEMAS.map((s) => [s.id, s] as const))("%s validates with no errors or warnings", (_id, schema) => {
    expect(validateCategorySchema(schema)).toEqual([]);
  });

  it.each(BUILTIN_SCHEMAS.map((s) => [s.id, s] as const))("%s has a required core and a usable simple tier", (_id, schema) => {
    expect(schema.parameters.filter((p) => p.requiredness === "required").length).toBeGreaterThanOrEqual(2);
    expect(schema.parameters.filter((p) => p.level === "simple").length).toBeGreaterThanOrEqual(3);
  });

  it("stores every quantity in its dimension's canonical unit", () => {
    for (const s of BUILTIN_SCHEMAS) {
      for (const p of s.parameters) {
        if (p.dataType === "quantity") expect(p.canonicalUnit, `${s.id}.${p.key}`).toBe(DIMENSIONS[p.dimension].canonicalUnit);
      }
    }
  });

  it("never offers an absolute-maximum-only constraint without derating guidance", () => {
    for (const s of BUILTIN_SCHEMAS) {
      for (const p of s.parameters) {
        if (p.dataType !== "quantity" || p.comparison === "informational") continue;
        if (p.allowedQualifiers.every(isLimitQualifier)) expect(p.deratingPolicy, `${s.id}.${p.key}`).toBeTruthy();
      }
    }
  });

  it("maps the starter seed's legacy category names to the schemas the migrated records use", () => {
    const legacyNames: Record<string, string> = {
      "sample-ti-tps54360": "Buck regulator",
      "sample-stm32g431": "Microcontroller",
      "sample-bmi270": "IMU",
      "sample-irf-mosfet": "MOSFET"
    };
    for (const c of sampleComponents) {
      expect(schemaRegistry.resolveLegacyCategory(legacyNames[c.id])?.id, c.id).toBe(c.categoryId);
    }
  });

  it("has an up-to-date schema lock", () => {
    const committed = JSON.parse(readFileSync(join(root, "src/domain/schema/schemas.lock.json"), "utf8"));
    expect(committed, SYNC_HINT).toEqual(buildLock(schemaRegistry.all()));
  });

  it("has up-to-date generated parameter dictionaries", () => {
    for (const s of schemaRegistry.all()) {
      const file = readFileSync(join(root, "docs/schemas", dictionaryFileName(s)), "utf8");
      expect(file, `${dictionaryFileName(s)}: ${SYNC_HINT}`).toBe(renderSchemaDictionary(s));
    }
    expect(readFileSync(join(root, "docs/schemas/README.md"), "utf8"), SYNC_HINT).toBe(renderDictionaryIndex(schemaRegistry.all()));
  });
});
