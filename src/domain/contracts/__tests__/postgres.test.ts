import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { buildCatalog } from "../../../data/catalog";
import { makeDecision, setDecision } from "../../design/decisions";
import { createProject, toggleShortlist } from "../../design/projects";
import { activeRequirements } from "../../design/selection";
import { BUILTIN_SCHEMAS, schemaRegistry } from "../../schema";
import type { UserPartInput } from "../../userParts";
import { componentRows, deviceRequirementRows, insertSql, projectRows, schemaRows } from "..";

/**
 * Contract test: the app's model, mapped by the contract functions, loads into
 * a real PostgreSQL (PGlite, in memory) under db/migrations/0001_initial.sql,
 * and the database's constraints reject the mistakes the app also rejects.
 */

const DDL = readFileSync(resolve(__dirname, "../../../../db/migrations/0001_initial.sql"), "utf8");
const NOW = "2026-12-03T12:00:00.000Z";

const userPart: UserPartInput = {
  id: "user-test-1", categoryId: "dc-dc-converter", manufacturer: "Acme", manufacturerPartNumber: "AC5V3",
  datasheetUrl: "https://example.com/ac5v3.pdf",
  specs: {
    v_in: [{ text: "4.5 V", qualifier: "rec_min" }, { text: "60 V", qualifier: "rec_max" }],
    v_out: [{ text: "0.8 V", qualifier: "rec_min" }, { text: "28 V", qualifier: "rec_max" }],
    i_out: [{ text: "3 A", qualifier: "rated" }],
    topology: [{ value: "buck" }]
  },
  createdAt: NOW, updatedAt: NOW
};

let db: PGlite;
const insert = async (table: string, row: object, suffix = "") => {
  const { text, params } = insertSql(table, row);
  await db.query(text + suffix, params);
};

beforeAll(async () => {
  db = new PGlite();
  await db.exec(DDL);
}, 30_000);

describe("PostgreSQL contract 1.0.0", () => {
  const catalog = buildCatalog([userPart]);
  const schema = schemaRegistry.latest("dc-dc-converter")!;
  const userRecord = () => catalog.components.find((c) => c.id === userPart.id)!;

  it("loads every built-in schema and its parameters", async () => {
    for (const s of BUILTIN_SCHEMAS) {
      const rows = schemaRows(s);
      await insert("category_schema", rows.schema);
      for (const p of rows.parameters) await insert("parameter_definition", p);
    }
    const { rows } = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM category_schema");
    expect(rows[0].n).toBe(BUILTIN_SCHEMAS.length);
  });

  it("loads the samples and a user-entered part with their facts and sources", async () => {
    expect(catalog.invalid).toEqual([]);
    for (const c of catalog.components) {
      const rows = componentRows(c);
      for (const s of rows.sources) await insert("source_document", s, " ON CONFLICT (id) DO NOTHING");
      await insert("component", rows.component);
      for (const f of rows.facts) await insert("spec_fact", f);
    }
    const { rows } = await db.query<{ origin: string; n: number }>("SELECT origin, count(*)::int AS n FROM component GROUP BY origin ORDER BY origin");
    expect(rows).toEqual([{ origin: "sample", n: catalog.components.length - 1 }, { origin: "user-entered", n: 1 }]);
  });

  it("answers engineering queries in canonical units", async () => {
    const { rows } = await db.query<{ mpn: string }>(
      `SELECT c.mpn FROM component c JOIN spec_fact f ON f.component_id = c.id
       WHERE c.category_id = 'dc-dc-converter' AND f.parameter_key = 'i_out' AND f.qualifier = 'rated' AND f.value_num >= 3 ORDER BY c.mpn`
    );
    expect(rows.map((r) => r.mpn)).toContain("AC5V3");
  });

  it("stores a project, its shortlist, device requirements and a decision with its checks", async () => {
    let p = createProject("Battery-powered sensor logger", undefined, NOW, "proj-test-1");
    const sub = "power";
    p = toggleShortlist(p, userPart.id, sub, NOW);
    const active = activeRequirements(schema, {});
    p = setDecision(p, makeDecision({ id: "dec-1", subsystemId: sub, component: userRecord(), requirements: active.requirements, schema, note: "Wide input range", now: NOW }));
    const rows = projectRows(p);
    await insert("project", rows.project);
    for (const s of rows.shortlist) await insert("shortlist_entry", s);
    for (const d of rows.decisions) {
      await insert("selection_decision", d.decision);
      for (const r of d.results) await insert("rule_result", r);
    }
    for (const r of deviceRequirementRows({ "dc-dc-converter": active.requirements })) await insert("project_requirement", r);

    const dec = await db.query<{ component_label: string; n: number }>(
      "SELECT d.component_label, (SELECT count(*)::int FROM rule_result r WHERE r.decision_id = d.id) AS n FROM selection_decision d WHERE superseded_at IS NULL"
    );
    expect(dec.rows).toEqual([{ component_label: "Acme AC5V3", n: rows.decisions[0].results.length }]);
    const snap = await db.query<{ k: string }>("SELECT jsonb_array_elements(requirements_snapshot)->>'paramKey' AS k FROM selection_decision");
    expect(snap.rows.map((r) => r.k)).toEqual(active.requirements.map((r) => r.paramKey));
  });

  describe("rejects what the app also rejects", () => {
    const fact = (patch: object) => ({
      component_id: userPart.id, category_id: "dc-dc-converter", schema_version: schema.version, parameter_key: "i_out",
      qualifier: "rated", value_num: 3, value_text: null, value_bool: null, value_set: null, unit_as_written: "A",
      source_text: "3 A", conditions: {}, condition_text: null, source_id: null, confidence: "user-entered", note: null, ...patch
    });
    const fails = (table: string, row: object) => expect(insert(table, row)).rejects.toThrow();

    it("accepts a well-formed fact (control case)", () => insert("spec_fact", fact({})));
    it("a duplicate manufacturer part number (case-insensitive)", () =>
      fails("component", { ...componentRows(userRecord()).component, id: "dup", mpn: "ac5v3", manufacturer: "ACME" }));
    it("an unknown qualifier", () => fails("spec_fact", fact({ qualifier: "peak" })));
    it("a number without a qualifier", () => fails("spec_fact", fact({ qualifier: null })));
    it("a fact with two values", () => fails("spec_fact", fact({ value_text: "3 A" })));
    it("a parameter the schema does not define", () => fails("spec_fact", fact({ parameter_key: "warp_factor" })));
    it("a non-http datasheet link", () =>
      fails("component", { ...componentRows(userRecord()).component, id: "bad-url", mpn: "X1", datasheet_url: "file:///c/ds.pdf" }));
    it("a second current decision for the same building block", async () => {
      const { rows } = await db.query<Record<string, unknown>>("SELECT id FROM selection_decision WHERE id = 'dec-1'");
      expect(rows).toHaveLength(1);
      const again = {
        id: "dec-2", project_id: "proj-test-1", subsystem_id: "power", component_id: userPart.id, component_label: "Acme AC5V3",
        category_id: "dc-dc-converter", schema_version: schema.version, note: "", verdict: "conditional", score: 50,
        requirements_snapshot: [], engine_version: "test", decided_at: NOW, superseded_at: null
      };
      await fails("selection_decision", again);
      // Superseding the old one first is the supported way to change a decision.
      await db.query("UPDATE selection_decision SET superseded_at = now() WHERE id = 'dec-1'");
      await insert("selection_decision", again);
    });
  });
});
