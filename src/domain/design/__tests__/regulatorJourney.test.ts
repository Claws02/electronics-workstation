import { describe, expect, it } from "vitest";
import { evaluateCandidate } from "../../evaluate";
import { requirementsFromDesign } from "../../requirements";
import { schemaRegistry } from "../../schema";
import { buildRecord, q, v, type SpecInput } from "../../specs";
import type { ComponentRecord } from "../../types";
import { buildUserPart, fieldLayout, formParameters, isUserPart, type UserPartInput } from "../../userParts";
import { inputChecklist, sizePowerRail, type PowerRailInputs } from "../powerRail";
import { ASSUMED_EFFICIENCY_PCT, estimateLoss, thermalChecks } from "../thermal";

const schema = schemaRegistry.latest("dc-dc-converter")!;
const base: PowerRailInputs = { source: { kind: "battery", chemistry: "li_ion", cells: 3 }, railVolts: 5, loadAmps: 2 };

function reg(specs: Record<string, SpecInput[]>): ComponentRecord {
  return buildRecord({
    id: "t-reg", manufacturer: "T", manufacturerPartNumber: "R1", name: "R1", categoryId: "dc-dc-converter",
    description: "", lifecycle: "active", sources: [], lastVerifiedAt: "x", tags: [], confidence: "manufacturer-verified", specs
  }, schemaRegistry);
}

const thermalPart = (extra: Record<string, SpecInput[]> = {}) => reg({
  r_th_ja: [q("40 K/W", "max")],
  t_j: [q("-40 °C", "rec_min"), q("125 °C", "rec_max")],
  efficiency: [q("90 %", "typ")],
  ...extra
});

describe("extended sizing inputs", () => {
  it("adds efficiency and mounting requirements, and the design's conditions on i_out", () => {
    const r = sizePowerRail({ ...base, efficiencyTargetPct: 88, ambientC: 60, mounting: "smd" });
    if (!r.ok) throw new Error(r.errors.join());
    const byKey = Object.fromEntries(r.requirements.map((x) => [x.paramKey, x]));
    expect(byKey.efficiency).toMatchObject({ comparison: "at_least", value: 88, conditions: { v_out: 5, i_out: 2 } });
    expect(byKey.mounting).toMatchObject({ comparison: "match", options: ["smd"] });
    expect(byKey.i_out.conditions).toEqual({ v_out: 5, t_a: 60 });
    expect(r.estimates.assumedEfficiencyPct).toBe(88);
  });

  it("validates the new inputs", () => {
    const r = sizePowerRail({ ...base, efficiencyTargetPct: 120, ambientC: 200, maxHeatWatts: 0 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(3);
  });

  it("lists what is given, assumed and skipped", () => {
    const bare = Object.fromEntries(inputChecklist(base).map((i) => [i.key, i.status]));
    expect(bare).toMatchObject({ source: "done", rail: "done", load: "done", peak: "skipped", efficiency: "assumed", ambient: "skipped", mounting: "skipped" });
    const full = inputChecklist({ ...base, peakAmps: 3, efficiencyTargetPct: 90, ambientC: 50, maxHeatWatts: 1, mounting: "smd" });
    expect(full.every((i) => i.status === "done")).toBe(true);
  });
});

describe("thermal estimate", () => {
  it("uses the part's efficiency, then the target, then the assumption", () => {
    expect(estimateLoss(thermalPart(), base).efficiencyPct).toBe(90);
    expect(estimateLoss(reg({}), { ...base, efficiencyTargetPct: 80 }).efficiencyPct).toBe(80);
    expect(estimateLoss(reg({}), base).efficiencyPct).toBe(ASSUMED_EFFICIENCY_PCT);
    // 10 W out at 90%: 1.111 W lost.
    expect(estimateLoss(thermalPart(), base).lossWatts).toBeCloseTo(10 / 0.9 - 10, 6);
  });

  it("passes with headroom, warns near the limit, fails above it", () => {
    // loss 1.111 W × 40 K/W = 44.4 K rise.
    const at = (ambientC: number) => thermalChecks(thermalPart(), schema, { ...base, ambientC })[0].status;
    expect(at(25)).toBe("pass"); // 69 °C
    expect(at(75)).toBe("warning"); // 119 °C, within 10 °C of 125
    expect(at(85)).toBe("fail"); // 129 °C
  });

  it("is unknown without θJA or a junction limit, and skipped without an ambient", () => {
    expect(thermalChecks(reg({ efficiency: [q("90 %", "typ")] }), schema, { ...base, ambientC: 25 })[0].status).toBe("unknown");
    expect(thermalChecks(thermalPart(), schema, base)).toEqual([]);
  });

  it("never passes on assumed efficiency or typical θJA", () => {
    const noEff = reg({ r_th_ja: [q("40 K/W", "max")], t_j: [q("125 °C", "rec_max")] });
    expect(thermalChecks(noEff, schema, { ...base, ambientC: 25 })[0].status).toBe("warning");
    const typTheta = thermalPart({ r_th_ja: [q("40 K/W", "typ")] });
    expect(thermalChecks(typTheta, schema, { ...base, ambientC: 25 })[0].status).toBe("warning");
  });

  it("uses a wider headroom when only the absolute max junction temperature is known", () => {
    const abs = thermalPart({ t_j: [q("150 °C", "abs_max")] });
    expect(thermalChecks(abs, schema, { ...base, ambientC: 90 })[0].status).toBe("warning"); // 134 °C, within 20 of 150
  });

  it("skips controllers, whose heat is in external MOSFETs", () => {
    const ctrl = thermalPart({ integration: [v("controller")] });
    expect(thermalChecks(ctrl, schema, { ...base, ambientC: 25 })[0].status).toBe("not_applicable");
  });

  it("checks the heat budget, unknown without the part's efficiency", () => {
    expect(thermalChecks(thermalPart(), schema, { ...base, maxHeatWatts: 2 })[0].status).toBe("warning");
    expect(thermalChecks(thermalPart(), schema, { ...base, maxHeatWatts: 1 })[0].status).toBe("fail");
    expect(thermalChecks(reg({}), schema, { ...base, maxHeatWatts: 2 })[0].status).toBe("unknown");
  });

  it("feeds the candidate verdict through the extra-checks hook", () => {
    const inputs = { ...base, ambientC: 85 };
    const sized = sizePowerRail(inputs);
    if (!sized.ok) throw new Error();
    const part = thermalPart({ v_in: [q("4.5 V", "rec_min"), q("28 V", "rec_max")], v_out: [q("0.8 V", "rec_min"), q("24 V", "rec_max")], i_out: [q("3 A", "rated")] });
    const e = evaluateCandidate(part, requirementsFromDesign(schema, sized.requirements), schema, undefined, (c) => thermalChecks(c, schema, inputs));
    expect(e.evaluations.find((x) => x.paramKey === "t_j")?.status).toBe("fail");
    expect(e.status).toBe("disqualified");
  });
});

describe("user-entered parts", () => {
  const input = (patch: Partial<UserPartInput> = {}): UserPartInput => ({
    id: "user-1", categoryId: "dc-dc-converter", manufacturer: "Acme", manufacturerPartNumber: "AC123",
    datasheetUrl: "https://example.com/ac123.pdf",
    specs: { v_in: [{ text: "4.5 V", qualifier: "rec_min" }, { text: "36 V", qualifier: "rec_max" }], i_out: [{ text: "2 A", qualifier: "rated" }], topology: [{ value: "buck" }], v_out: [{ text: "", qualifier: "rec_min" }] },
    createdAt: "2026-12-03T00:00:00Z", updatedAt: "2026-12-03T00:00:00Z", ...patch
  });

  it("builds a validated record marked as entered by you, with the datasheet as source", () => {
    const r = buildUserPart(input(), schemaRegistry);
    if (!r.ok) throw new Error(r.errors.join());
    expect(isUserPart(r.record)).toBe(true);
    expect(r.record.specifications.i_out[0]).toMatchObject({ value: 2, confidence: "user-entered", sourceId: "src-user-1" });
    expect(r.record.sources[0].url).toBe("https://example.com/ac123.pdf");
    expect(r.record.specifications.v_out).toBeUndefined(); // blank fields are not stored
  });

  it("requires provenance and identity", () => {
    const r = buildUserPart(input({ manufacturer: " ", datasheetUrl: "ac123.pdf" }), schemaRegistry);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.join(" ")).toMatch(/Manufacturer.*Datasheet link/s);
  });

  it("rejects wrong units through the same schema validation", () => {
    const r = buildUserPart(input({ specs: { i_out: [{ text: "2 V", qualifier: "rated" }] } }), schemaRegistry);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors[0]).toMatch(/i_out.*voltage unit/);
  });

  it("lays out the form from the schema", () => {
    const params = formParameters(schema);
    expect(params[0].requiredness).toBe("required");
    expect(params.some((p) => p.key === "package")).toBe(false);
    const p = (k: string) => schema.parameters.find((x) => x.key === k)!;
    expect(fieldLayout(p("v_in"))).toMatchObject({ kind: "range", low: "rec_min", high: "rec_max" });
    expect(fieldLayout(p("i_out"))).toEqual({ kind: "single", qualifiers: ["rated"] });
    expect(fieldLayout(p("topology"))).toEqual({ kind: "choice" });
    expect(fieldLayout(p("features"))).toEqual({ kind: "multi" });
  });
});
