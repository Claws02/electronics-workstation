import { describe, expect, it } from "vitest";
import { buildCatalog } from "../../../data/catalog";
import { rankCandidates } from "../../evaluate";
import { schemaRegistry } from "../../schema";
import { getPreset, presetsFor, runPreset, USE_CASE_PRESETS, type IntakeAnswers } from "../presets";

const catalog = buildCatalog([]).components;

function run(id: string, answers: IntakeAnswers) {
  const preset = getPreset(id)!;
  const schema = schemaRegistry.latest(preset.categoryId)!;
  const r = runPreset(preset, schema, answers);
  if (!r.ok) throw new Error([...r.missing, ...r.errors].join("; "));
  const ranked = rankCandidates(catalog, r.requirements, schema);
  const statusOf = (mpn: string) => ranked.find((e) => e.component.manufacturerPartNumber === mpn)!;
  const check = (mpn: string, key: string) => statusOf(mpn).evaluations.find((e) => e.paramKey === key)?.status;
  return { r, ranked, statusOf, check };
}

const SAMPLE_ANSWERS: Record<string, IntakeAnswers> = {
  "mosfet-motor-drive": { v_bus: 25.2, i_cont: 20 },
  "mosfet-load-switch": { side: "low", v_rail: 12, i_load: 2 },
  "mosfet-reverse-polarity": { v_supply: 12, i_load: 2 },
  "dcdc-step-down": { v_in_min: 9, v_in_max: 25.2, v_out: 5, i_out: 2 },
  "dcdc-always-on": { v_in_min: 6, v_in_max: 8.4, v_out: 3.3, i_out: 0.05, i_q: 0.00005 }
};

describe("use-case presets", () => {
  it("are well formed: real schema keys, unique ids, every requirement explained", () => {
    expect(new Set(USE_CASE_PRESETS.map((p) => p.id)).size).toBe(USE_CASE_PRESETS.length);
    expect(Object.keys(SAMPLE_ANSWERS).sort()).toEqual(USE_CASE_PRESETS.map((p) => p.id).sort());
    expect(presetsFor("mosfet").map((p) => p.id)).toEqual(["mosfet-motor-drive", "mosfet-load-switch", "mosfet-reverse-polarity"]);
    expect(presetsFor("dc-dc-converter")).toHaveLength(2);
    for (const p of USE_CASE_PRESETS) {
      const schema = schemaRegistry.latest(p.categoryId)!;
      const answers = SAMPLE_ANSWERS[p.id];
      const r = runPreset(p, schema, answers);
      if (!r.ok) throw new Error(`${p.id}: ${[...r.missing, ...r.errors].join("; ")}`);
      for (const req of r.requirements) {
        expect(schema.parameters.some((x) => x.key === req.paramKey), `${p.id}/${req.paramKey}`).toBe(true);
        expect(req.rationale, `${p.id}/${req.paramKey} rationale`).toBeTruthy();
      }
    }
  });

  it("asks only for what's missing, and says what it assumed", () => {
    const preset = getPreset("mosfet-motor-drive")!;
    const schema = schemaRegistry.latest("mosfet")!;
    expect(runPreset(preset, schema, {})).toEqual({ ok: false, missing: ["Highest battery / bus voltage", "Continuous current per FET"], errors: [] });
    const r = runPreset(preset, schema, { v_bus: 25.2, i_cont: 20 });
    if (!r.ok) throw new Error();
    expect(Object.fromEntries(r.checklist.map((c) => [c.key, c.status]))).toEqual({ v_bus: "done", i_cont: "done", v_drive: "assumed", p_cond: "skipped", ambient: "skipped", mounting: "skipped" });
    expect(r.requirements.find((x) => x.paramKey === "r_ds_on")).toBeUndefined(); // no loss budget, no invented limit
  });

  it("rejects impossible answers", () => {
    const schema = schemaRegistry.latest("mosfet")!;
    const r = runPreset(getPreset("mosfet-motor-drive")!, schema, { v_bus: -5, i_cont: 5000 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(2);
    const d = runPreset(getPreset("dcdc-step-down")!, schemaRegistry.latest("dc-dc-converter")!, { v_in_min: 5, v_in_max: 12, v_out: 5, i_out: 1 });
    expect(d.ok).toBe(false);
    if (!d.ok) expect(d.errors[0]).toMatch(/output below the lowest input/);
  });

  it("motor drive: adds ringing allowance to V_DS and derives R_DS(on) from the loss budget at the gate drive", () => {
    const { r, check, statusOf } = run("mosfet-motor-drive", { v_bus: 25.2, i_cont: 20, p_cond: 1.5 });
    const byKey = Object.fromEntries(r.requirements.map((x) => [x.paramKey, x]));
    expect(byKey.v_ds.value).toBeCloseTo(31.5, 6);
    expect(byKey.r_ds_on.value).toBeCloseTo(1.5 / 400, 9);
    expect(byKey.r_ds_on.conditions).toEqual({ v_gs: 10 });
    expect(check("CSD17573Q5B", "v_ds")).toBe("fail"); // 30 V part on a 6S bus
    expect(check("CSD18540Q5B", "v_ds")).toBe("pass"); // 60 V ≥ 31.5 V × 1.2
    expect(check("IRLZ44N", "r_ds_on")).toBe("fail"); // 22 mΩ vs 3.75 mΩ
    expect(statusOf("CSD25402Q3A").status).toBe("disqualified"); // P-channel
  });

  it("load switch: high side uses the rail as |V_GS|; low side uses the logic voltage", () => {
    const high = run("mosfet-load-switch", { side: "high", v_rail: 12, i_load: 5 });
    expect(high.r.requirements.find((x) => x.paramKey === "r_ds_on")!.conditions).toEqual({ v_gs: 12 });
    expect(high.check("CSD25402Q3A", "channel_type")).toBe("pass");
    expect(high.check("CSD18540Q5B", "channel_type")).toBe("fail");
    const low = run("mosfet-load-switch", { side: "low", v_rail: 12, i_load: 5, v_logic: 4.5 });
    expect(low.r.requirements.find((x) => x.paramKey === "r_ds_on")!.conditions).toEqual({ v_gs: 4.5 });
    expect(low.check("FDMC8010", "r_ds_on")).toBe("pass"); // 1.8 mΩ max at 4.5 V vs 48 mΩ
  });

  it("reverse polarity: catches a supply above the gate rating", () => {
    const { check } = run("mosfet-reverse-polarity", { v_supply: 14.4, i_load: 5 });
    expect(check("CSD25402Q3A", "v_gs")).toBe("fail"); // ±12 V gate on a 14.4 V system
  });

  it("DC-DC: step-down ratings and the always-on quiescent budget use guaranteed values", () => {
    const step = run("dcdc-step-down", { v_in_min: 9, v_in_max: 25.2, v_out: 5, i_out: 2 });
    expect(step.check("LMR33630", "v_in")).toBe("pass");
    expect(step.check("LM5164", "i_out")).toBe("fail"); // 1 A part, 2.5 A need
    const on = run("dcdc-always-on", { v_in_min: 6, v_in_max: 8.4, v_out: 3.3, i_out: 0.05, i_q: 0.00003 });
    expect(on.check("LMR33630", "i_q")).toBe("fail"); // 34 µA max > 30 µA, though 24 µA typ
    expect(on.check("TPS62933", "i_q")).toBe("warning"); // typical-only figure
  });
});
