import { describe, expect, it } from "vitest";
import { sampleComponents } from "../../data/sampleComponents";
import { buildComparison } from "../compare";
import { ABS_LIMIT_MARGIN, evaluateCandidate, evaluateRequirement, rankCandidates } from "../evaluate";
import { describeRequirement, makeRequirement, requirementsFromDesign, templateRequirements, validateTemplates } from "../requirements";
import { schemaRegistry } from "../schema";
import { RecordError, buildRecord, completeness, q, summarizeSpec, v, type SpecInput } from "../specs";
import type { ComponentRecord, Requirement } from "../types";

const dcdc = schemaRegistry.latest("dc-dc-converter")!;
const mosfet = schemaRegistry.latest("mosfet")!;

function part(categoryId: string, specs: Record<string, SpecInput[]>, extra: Partial<ComponentRecord> = {}): ComponentRecord {
  return buildRecord({
    id: `t-${Math.random().toString(36).slice(2)}`,
    manufacturer: "Test",
    manufacturerPartNumber: "T1",
    name: "Test part",
    categoryId,
    description: "",
    lifecycle: "active",
    sources: [],
    lastVerifiedAt: "2026-12-03T00:00:00Z",
    tags: [],
    confidence: "manufacturer-verified",
    specs,
    ...extra
  }, schemaRegistry);
}

const req = (schemaId: string, paramKey: string, text?: string, more: Partial<Requirement> = {}): Requirement => {
  const schema = schemaRegistry.latest(schemaId)!;
  return { ...makeRequirement(schema, { paramKey, text }, "user"), ...more };
};

const status = (c: ComponentRecord, r: Requirement) => evaluateRequirement(c, r, schemaRegistry.latest(c.categoryId)!).status;

describe("records", () => {
  it("builds every seed record against its schema, labelled unverified", () => {
    expect(sampleComponents.length).toBe(4);
    for (const c of sampleComponents) {
      expect(c.schemaVersion).toBe(schemaRegistry.latest(c.categoryId)!.version);
      for (const vals of Object.values(c.specifications)) for (const sv of vals) expect(sv.confidence).toBe("unverified");
    }
  });

  it("stores canonical values and keeps the source text", () => {
    const tps = sampleComponents.find((c) => c.id === "sample-ti-tps54360")!;
    expect(tps.specifications.f_sw[0]).toMatchObject({ value: 500000, unit: "kHz", source: "500 kHz", qualifier: "typ" });
    const mcu = sampleComponents.find((c) => c.id === "sample-stm32g431")!;
    expect(mcu.specifications.flash[0].value).toBe(128 * 1024 * 8);
  });

  it("rejects wrong-dimension units, disallowed qualifiers and unknown keys", () => {
    expect(() => part("dc-dc-converter", { i_out: [q("2200 mAh", "rated")] })).toThrow(RecordError);
    expect(() => part("dc-dc-converter", { i_out: [q("3 A", "typ")] })).toThrow(/qualifier 'typ' not allowed/);
    expect(() => part("dc-dc-converter", { inputVoltageMin: [q("4.5 V", "rec_min")] })).toThrow(/not a parameter/);
    expect(() => part("mosfet", { channel_type: [v("x_channel")] })).toThrow(/not an allowed option/);
    expect(() => part("mosfet", { r_ds_on: [q("22 mΩ", "max", { v_gs: "10 A" })] })).toThrow(/condition v_gs/);
  });

  it("computes completeness from the schema", () => {
    expect(completeness(part("dc-dc-converter", {}), dcdc)).toBe(0);
    const tps = sampleComponents.find((c) => c.id === "sample-ti-tps54360")!;
    const pct = completeness(tps, dcdc);
    expect(pct).toBeGreaterThan(0);
    expect(pct).toBeLessThan(100);
  });

  it("summarizes stated values for display", () => {
    const tps = sampleComponents.find((c) => c.id === "sample-ti-tps54360")!;
    const p = (k: string) => dcdc.parameters.find((x) => x.key === k)!;
    expect(summarizeSpec(p("v_in"), tps.specifications.v_in)).toBe("4.5–60 V recommended");
    expect(summarizeSpec(p("i_out"), tps.specifications.i_out)).toBe("3.5 A rated");
    expect(summarizeSpec(p("topology"), tps.specifications.topology)).toBe("Buck (step-down)");
  });
});

describe("one-sided comparisons", () => {
  it("passes at the boundary and fails just past it", () => {
    const c = part("dc-dc-converter", { i_out: [q("3 A", "rated")] });
    expect(status(c, req("dc-dc-converter", "i_out", "3 A"))).toBe("pass");
    expect(status(c, req("dc-dc-converter", "i_out", "3001 mA"))).toBe("fail");
  });

  it("compares across units of the same dimension", () => {
    const c = part("mosfet", { r_ds_on: [q("0.022 Ω", "max")] });
    expect(status(c, req("mosfet", "r_ds_on", "22 mΩ"))).toBe("pass");
    expect(status(c, req("mosfet", "r_ds_on", "21.9 mΩ"))).toBe("fail");
  });

  it("reports missing data as unknown", () => {
    const c = part("dc-dc-converter", {});
    const e = evaluateRequirement(c, req("dc-dc-converter", "i_out", "1 A"), dcdc);
    expect(e.status).toBe("unknown");
    expect(e.explanation).toMatch(/not a pass/);
  });

  it("gives typical-only values WARNING at best", () => {
    const c = part("dc-dc-converter", { i_q: [q("20 µA", "typ")] });
    expect(status(c, req("dc-dc-converter", "i_q", "50 µA"))).toBe("warning");
    expect(status(c, req("dc-dc-converter", "i_q", "10 µA"))).toBe("fail");
  });

  it("prefers the guaranteed value over the typical one", () => {
    const c = part("dc-dc-converter", { i_q: [q("20 µA", "typ"), q("40 µA", "max")] });
    expect(status(c, req("dc-dc-converter", "i_q", "50 µA"))).toBe("pass");
    expect(status(c, req("dc-dc-converter", "i_q", "30 µA"))).toBe("fail");
  });

  it("does not treat a max-only spread value as a guaranteed minimum", () => {
    // i_limit allows min/typ/max: only "max" known means the guaranteed limit may be lower.
    const c = part("dc-dc-converter", { i_limit: [q("5 A", "max")] });
    expect(status(c, req("dc-dc-converter", "i_limit", "4 A"))).toBe("warning");
    expect(status(c, req("dc-dc-converter", "i_limit", "6 A"))).toBe("fail");
  });

  it("treats max as the capability when the parameter has no min (full-scale range)", () => {
    const c = part("imu", { accel_range: [q("±16 g", "max")] });
    expect(status(c, req("imu", "accel_range", "16 g"))).toBe("pass");
    expect(status(c, req("imu", "accel_range", "32 g"))).toBe("fail");
  });

  it("needs margin below an absolute maximum rating", () => {
    const c = part("mosfet", { v_ds: [q("50 V", "abs_max")] });
    const limitPass = 50 * (1 - ABS_LIMIT_MARGIN);
    expect(status(c, req("mosfet", "v_ds", `${limitPass} V`))).toBe("pass");
    expect(status(c, req("mosfet", "v_ds", "45 V"))).toBe("warning");
    expect(status(c, req("mosfet", "v_ds", "50 V"))).toBe("warning");
    expect(status(c, req("mosfet", "v_ds", "51 V"))).toBe("fail");
    const e = evaluateRequirement(c, req("mosfet", "v_ds", "30 V"), mosfet);
    expect(e.notes.join(" ")).toMatch(/Derating/);
  });
});

describe("window_covers", () => {
  const conv = part("dc-dc-converter", { v_in: [q("4.5 V", "rec_min"), q("60 V", "rec_max"), q("65 V", "abs_max")] });

  it("passes when the recommended range covers the need, inclusive", () => {
    expect(status(conv, req("dc-dc-converter", "v_in", "4.5-60 V"))).toBe("pass");
    expect(status(conv, req("dc-dc-converter", "v_in", "7-25.2 V"))).toBe("pass");
  });

  it("fails when either end is outside", () => {
    expect(status(conv, req("dc-dc-converter", "v_in", "3.3-12 V"))).toBe("fail");
    expect(status(conv, req("dc-dc-converter", "v_in", "12-62 V"))).toBe("fail");
  });

  it("is unknown when an end has no data, unless the other end already fails", () => {
    const half = part("dc-dc-converter", { v_in: [q("60 V", "rec_max")] });
    expect(status(half, req("dc-dc-converter", "v_in", "7-25 V"))).toBe("unknown");
    expect(status(half, req("dc-dc-converter", "v_in", "7-70 V"))).toBe("fail");
  });

  it("gives WARNING at best when only absolute limits are known", () => {
    const abs = part("mosfet", { v_gs: [q("-20 V", "abs_min"), q("20 V", "abs_max")] });
    expect(status(abs, req("mosfet", "v_gs", "0-10 V"))).toBe("warning");
    expect(status(abs, req("mosfet", "v_gs", "0-25 V"))).toBe("fail");
  });

  it("matches a fixed (nominal) output exactly", () => {
    const fixed = part("dc-dc-converter", { v_out: [q("5 V", "nominal")] });
    expect(status(fixed, req("dc-dc-converter", "v_out", "5 V"))).toBe("pass");
    expect(status(fixed, req("dc-dc-converter", "v_out", "3.3 V"))).toBe("fail");
    expect(status(fixed, req("dc-dc-converter", "v_out", "3-5 V"))).toBe("fail");
  });

  it("covers temperature ranges with negative ends", () => {
    const c = part("imu", { t_a: [q("-40 °C", "rec_min"), q("85 °C", "rec_max")] });
    expect(status(c, req("imu", "t_a", "-40 to 85 °C"))).toBe("pass");
    expect(status(c, req("imu", "t_a", "-40 to 105 °C"))).toBe("fail");
    expect(status(c, req("imu", "t_a", "-40 °F to 185 °F"))).toBe("pass"); // same range in °F
  });
});

describe("target, choice and flag comparisons", () => {
  it("checks a nominal value within tolerance, and typical only as warning", () => {
    const c = part("capacitor", { capacitance: [q("10 µF", "nominal")] });
    expect(status(c, req("capacitor", "capacitance", "10 µF", { tolerancePct: 20 }))).toBe("pass");
    expect(status(c, req("capacitor", "capacitance", "12 µF", { tolerancePct: 20 }))).toBe("pass");
    expect(status(c, req("capacitor", "capacitance", "22 µF", { tolerancePct: 20 }))).toBe("fail");
    const typ = part("dc-dc-converter", { f_sw: [q("500 kHz", "typ")] });
    expect(status(typ, req("dc-dc-converter", "f_sw", "500 kHz"))).toBe("warning");
  });

  it("accepts an adjustable range that includes the target", () => {
    const c = part("dc-dc-converter", { f_sw: [q("100 kHz", "rec_min"), q("2.5 MHz", "rec_max")] });
    expect(status(c, req("dc-dc-converter", "f_sw", "1 MHz"))).toBe("pass");
    expect(status(c, req("dc-dc-converter", "f_sw", "3 MHz"))).toBe("fail");
  });

  it("matches enums, requires every set member, and checks flags", () => {
    const m = part("mosfet", { channel_type: [v("p_channel")], aec_q101: [v(false)] });
    expect(status(m, { ...req("mosfet", "channel_type"), options: ["n_channel"] })).toBe("fail");
    expect(status(m, { ...req("mosfet", "channel_type"), options: ["n_channel", "p_channel"] })).toBe("pass");
    expect(status(m, { ...req("mosfet", "aec_q101"), flag: true })).toBe("fail");
    const i = part("imu", { interfaces: [v(["i2c", "spi"])] });
    expect(status(i, { ...req("imu", "interfaces"), options: ["spi"] })).toBe("pass");
    expect(status(i, { ...req("imu", "interfaces"), options: ["spi", "i3c"] })).toBe("fail");
    expect(status(part("imu", {}), { ...req("imu", "interfaces"), options: ["spi"] })).toBe("unknown");
  });
});

describe("test conditions", () => {
  it("notes missing test conditions without changing the verdict", () => {
    const c = part("mosfet", { r_ds_on: [q("22 mΩ", "max")] });
    const e = evaluateRequirement(c, req("mosfet", "r_ds_on", "50 mΩ"), mosfet);
    expect(e.status).toBe("pass");
    expect(e.notes.join(" ")).toMatch(/Test conditions not on file.*Gate-source voltage/);
  });

  it("warns when the value was measured under different conditions than the design", () => {
    const c = part("mosfet", { r_ds_on: [q("22 mΩ", "max", { v_gs: "10 V", t_j: "25 °C" })] });
    const e = evaluateRequirement(c, req("mosfet", "r_ds_on", "50 mΩ", { conditions: { v_gs: 4.5 } }), mosfet);
    expect(e.status).toBe("warning");
    expect(e.notes.join(" ")).toMatch(/Gate-source voltage = 10 V, but your design uses 4.5 V/);
  });

  it("uses the value measured closest to the design's conditions", () => {
    const c = part("mosfet", {
      r_ds_on: [q("22 mΩ", "max", { v_gs: "10 V" }), q("35 mΩ", "max", { v_gs: "4.5 V" })]
    });
    const at45 = evaluateRequirement(c, req("mosfet", "r_ds_on", "30 mΩ", { conditions: { v_gs: 4.5 } }), mosfet);
    expect(at45.status).toBe("fail");
    expect(at45.used[0].source).toBe("35 mΩ");
    // No design conditions: the conservative (worst) value is used.
    expect(status(c, req("mosfet", "r_ds_on", "30 mΩ"))).toBe("fail");
  });
});

describe("candidate evaluation", () => {
  it("marks requirements for other categories not applicable", () => {
    const m = part("mosfet", { v_ds: [q("55 V", "abs_max")] });
    expect(evaluateRequirement(m, req("dc-dc-converter", "i_out", "1 A"), dcdc).status).toBe("not_applicable");
    expect(rankCandidates([m], [req("dc-dc-converter", "i_out", "1 A")], dcdc)).toEqual([]);
  });

  it("aggregates: fail beats unknown beats warning; optional checks never disqualify", () => {
    const c = part("dc-dc-converter", { i_out: [q("3 A", "rated")], v_in: [q("4.5 V", "rec_min"), q("60 V", "rec_max")], i_q: [q("1 mA", "typ")] });
    const reqs = [req("dc-dc-converter", "i_out", "2 A"), req("dc-dc-converter", "v_in", "7-25 V")];
    expect(evaluateCandidate(c, reqs, dcdc).status).toBe("qualified");
    expect(evaluateCandidate(c, [...reqs, req("dc-dc-converter", "i_q", "10 µA", { required: false })], dcdc).status).toBe("qualified");
    expect(evaluateCandidate(c, [...reqs, req("dc-dc-converter", "i_q", "2 mA", { required: true })], dcdc).status).toBe("conditional");
    expect(evaluateCandidate(c, [...reqs, req("dc-dc-converter", "v_out", "5 V")], dcdc).status).toBe("insufficient-data");
    expect(evaluateCandidate(c, [...reqs, req("dc-dc-converter", "i_out", "4 A")], dcdc).status).toBe("disqualified");
  });

  it("flags non-active lifecycle as conditional", () => {
    const c = part("dc-dc-converter", { i_out: [q("3 A", "rated")] }, { lifecycle: "unknown" });
    expect(evaluateCandidate(c, [req("dc-dc-converter", "i_out", "2 A")], dcdc).status).toBe("conditional");
  });
});

describe("requirements", () => {
  it("has valid templates for every category", () => {
    expect(() => validateTemplates(schemaRegistry)).not.toThrow();
    for (const s of schemaRegistry.categories()) expect(templateRequirements(s).length, s.id).toBeGreaterThan(0);
  });

  it("describes requirements in plain language with the user's unit", () => {
    const p = (k: string) => dcdc.parameters.find((x) => x.key === k)!;
    expect(describeRequirement(p("v_in"), req("dc-dc-converter", "v_in", "7-25.2 V"))).toBe("covers 7–25.2 V");
    expect(describeRequirement(p("i_out"), req("dc-dc-converter", "i_out", "500 mA"))).toBe("at least 500 mA");
    expect(describeRequirement(p("topology"), { ...req("dc-dc-converter", "topology"), options: ["buck", "boost"] })).toBe("is Buck (step-down) or Boost (step-up)");
  });

  it("evaluates seed parts sensibly against their category templates", () => {
    for (const c of sampleComponents) {
      const schema = schemaRegistry.latest(c.categoryId)!;
      const e = evaluateCandidate(c, templateRequirements(schema), schema);
      expect(e.evaluations.every((x) => x.status !== "not_applicable"), c.id).toBe(true);
      expect(e.warnings.join(" ")).toMatch(/unverified/);
    }
  });

  it("drops design requirements for parameters the schema lacks", () => {
    const r = requirementsFromDesign(dcdc, [
      { paramKey: "v_in", comparison: "window_covers", min: 7, max: 25.2, unit: "V", rationale: "x" },
      { paramKey: "nope", comparison: "at_least", value: 1, unit: "A", rationale: "x" }
    ]);
    expect(r.map((x) => x.paramKey)).toEqual(["v_in"]);
    expect(r[0].origin).toBe("design");
  });
});

describe("comparison", () => {
  it("builds rows in schema order and keeps missing values visible", () => {
    const [a, b] = [sampleComponents[0], sampleComponents[3]];
    const rows = buildComparison([a, b], schemaRegistry);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.values).toHaveLength(2);
    expect(rows.some((r) => r.values.some((x) => x.text === undefined))).toBe(true);
  });
});
