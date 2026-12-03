import { describe, expect, it } from "vitest";
import { evaluateCandidate } from "../../evaluate";
import { makeRequirement } from "../../requirements";
import { schemaRegistry } from "../../schema";
import { buildRecord, q } from "../../specs";
import { clearDecision, decisionDrift, makeDecision, setDecision } from "../decisions";
import { createProject, toggleShortlist } from "../projects";

const schema = schemaRegistry.latest("dc-dc-converter")!;
const part = buildRecord({
  id: "r1", manufacturer: "T", manufacturerPartNumber: "R1", name: "R1", categoryId: "dc-dc-converter",
  description: "", lifecycle: "active", sources: [], lastVerifiedAt: "x", tags: [], confidence: "manufacturer-verified",
  specs: { i_out: [q("3 A", "rated")] }
}, schemaRegistry);
const need = (amps: number) => [makeRequirement(schema, { paramKey: "i_out", text: `${amps} A`, required: true }, "user")];

describe("selection decisions", () => {
  it("freezes the requirements, verdict and checks at the time of choosing", () => {
    const reqs = need(2);
    const d = makeDecision({ id: "d", subsystemId: "power", component: part, requirements: reqs, schema, note: "  fits  ", now: "2026-12-03T00:00:00Z" });
    reqs[0].value = 99; // later edits must not rewrite the snapshot
    expect(d).toMatchObject({ componentLabel: "T R1", note: "fits", verdict: "qualified" });
    expect(d.requirements[0].value).toBe(2);
    expect(d.checks.map((c) => c.status)).toEqual(["pass"]);
  });

  it("reports no drift when nothing changed, and explains what changed otherwise", () => {
    const d = makeDecision({ id: "d", subsystemId: "power", component: part, requirements: need(2), schema, note: "" });
    expect(decisionDrift(d, evaluateCandidate(part, need(2), schema))).toEqual({ changed: false, changes: [] });
    const later = decisionDrift(d, evaluateCandidate(part, need(5), schema));
    expect(later.changed).toBe(true);
    expect(later.changes.join(" ")).toMatch(/Verdict was “meets requirements”, now “fails a requirement”.*pass → fail/s);
    expect(decisionDrift(d, undefined).changes[0]).toMatch(/no longer in the catalog/);
  });

  it("is one per building block, and goes away when the part leaves the shortlist", () => {
    let p = toggleShortlist(createProject("x", undefined, "2026-12-03T00:00:00Z", "p"), "r1", "power");
    p = setDecision(p, makeDecision({ id: "d1", subsystemId: "power", component: part, requirements: need(2), schema, note: "" }));
    p = setDecision(p, makeDecision({ id: "d2", subsystemId: "power", component: part, requirements: need(1), schema, note: "" }));
    expect(Object.values(p.decisions).map((d) => d.id)).toEqual(["d2"]);
    expect(clearDecision(p, "power").decisions).toEqual({});
    expect(toggleShortlist(p, "r1", "power").decisions).toEqual({});
  });
});
