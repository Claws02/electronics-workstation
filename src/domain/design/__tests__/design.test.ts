import { describe, expect, it } from "vitest";
import { sampleComponents } from "../../../data/sampleComponents";
import { CATEGORY_TEMPLATES, categoryIdOf, legacyRequirementsFromDesign, specLabel } from "../../../data/legacyAdapter";
import { evaluateCandidate } from "../../evaluate";
import { schemaRegistry } from "../../schema";
import { REFERENCE_ARCHITECTURES } from "../architectures";
import { matchIdea } from "../matchIdea";
import { inputRange, sizePowerRail, type PowerRailResult } from "../powerRail";
import { createProject, isShortlisted, nameFromIdea, shortlistFor, toggleShortlist } from "../projects";

const ok = (r: ReturnType<typeof sizePowerRail>): PowerRailResult => {
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r;
};

describe("reference architectures", () => {
  it("have unique ids, unique subsystem ids, and only reference real category schemas", () => {
    const ids = REFERENCE_ARCHITECTURES.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of REFERENCE_ARCHITECTURES) {
      const subIds = a.subsystems.map((s) => s.id);
      expect(new Set(subIds).size, a.id).toBe(subIds.length);
      for (const s of a.subsystems) {
        if (s.categoryId) expect(schemaRegistry.latest(s.categoryId), `${a.id}/${s.id}`).toBeDefined();
        expect(s.decisions.length, `${a.id}/${s.id}`).toBeGreaterThan(0);
        expect(s.searchTerm.trim(), `${a.id}/${s.id}`).not.toBe("");
      }
      expect(a.keywords.every((k) => k === k.toLowerCase()), a.id).toBe(true);
    }
  });

  it("only mark DC-DC subsystems as wizard-sized", () => {
    for (const a of REFERENCE_ARCHITECTURES) {
      for (const s of a.subsystems.filter((x) => x.sizedByPowerRailWizard)) expect(s.categoryId).toBe("dc-dc-converter");
    }
  });

  it("flag mains work with safety notes", () => {
    const relay = REFERENCE_ARCHITECTURES.find((a) => a.id === "smart-relay")!;
    expect(relay.safetyNotes.join(" ")).toMatch(/mains/i);
  });
});

describe("matchIdea", () => {
  it("matches an idea to the right architecture and explains why", () => {
    const [top] = matchIdea("FPV quadcopter with a 5V rail for a camera");
    expect(top.architecture.id).toBe("multirotor-drone");
    expect(top.matchedKeywords).toEqual(expect.arrayContaining(["fpv", "quadcopter"]));
  });

  it.each([
    ["battery powered soil moisture sensor with LoRa", "iot-sensor-node"],
    ["BLDC motor controller for a robot arm", "bldc-motor-controller"],
    ["Wi-Fi LED strip controller", "led-controller"],
    ["smart relay to open my garage door", "smart-relay"],
    ["rechargeable USB-C macropad", "usb-c-gadget"]
  ])("%s → %s", (idea, id) => {
    expect(matchIdea(idea)[0]?.architecture.id).toBe(id);
  });

  it("matches whole words only and handles punctuation and case", () => {
    expect(matchIdea("A LEDGER for my business").map((m) => m.architecture.id)).not.toContain("led-controller");
    expect(matchIdea("Drone!!!")[0].architecture.id).toBe("multirotor-drone");
  });

  it("returns nothing for empty or unrelated ideas", () => {
    expect(matchIdea("   ")).toEqual([]);
    expect(matchIdea("a cookbook of soups")).toEqual([]);
  });

  it("weights multi-word phrases above single words", () => {
    const [m] = matchIdea("flight controller");
    expect(m.score).toBeGreaterThanOrEqual(2);
  });
});

describe("power-rail sizing", () => {
  it("6S LiPo to 5 V at 3 A: buck, with explained margin", () => {
    const r = ok(sizePowerRail({ source: { kind: "battery", chemistry: "li_ion", cells: 6 }, railVolts: 5, loadAmps: 3 }));
    expect(r.vin).toMatchObject({ min: 18, max: 25.2 });
    expect(r.topology).toBe("buck");
    const iout = r.requirements.find((q) => q.paramKey === "i_out")!;
    expect(iout.value).toBe(3.75);
    expect(iout.rationale).toMatch(/25% margin/);
    expect(r.requirements.find((q) => q.paramKey === "v_in")).toMatchObject({ min: 18, max: 25.2, comparison: "window_covers" });
    expect(r.ldoHint).toBeUndefined(); // (25.2-5)*3 W is far too much for an LDO
  });

  it("1S Li-ion to 3.3 V spans the output: buck-boost", () => {
    const r = ok(sizePowerRail({ source: { kind: "battery", chemistry: "li_ion", cells: 1 }, railVolts: 3.3, loadAmps: 0.1 }));
    expect(r.vin).toMatchObject({ min: 3, max: 4.2 });
    expect(r.topology).toBe("buck_boost");
    expect(r.ldoHint).toMatch(/LDO/);
  });

  it("1S Li-ion to 5 V: boost, with output-disconnect note", () => {
    const r = ok(sizePowerRail({ source: { kind: "battery", chemistry: "li_ion", cells: 1 }, railVolts: 5, loadAmps: 0.5 }));
    expect(r.topology).toBe("boost");
    expect(r.notes.join(" ")).toMatch(/disconnect/);
  });

  it("USB to 3.3 V at low current suggests an LDO; low headroom is flagged near the input", () => {
    const usb = ok(sizePowerRail({ source: { kind: "usb" }, railVolts: 3.3, loadAmps: 0.2 }));
    expect(usb.topology).toBe("buck");
    expect(usb.ldoHint).toMatch(/0\.39 W/);
    const tight = ok(sizePowerRail({ source: { kind: "usb" }, railVolts: 4.2, loadAmps: 0.2 }));
    expect(tight.notes.join(" ")).toMatch(/Low headroom/);
  });

  it("adds a current-limit requirement only for a real peak", () => {
    const base = { source: { kind: "dc_supply", volts: 12, tolerancePct: 10 } as const, railVolts: 5, loadAmps: 1 };
    expect(ok(sizePowerRail(base)).requirements.map((q) => q.paramKey)).not.toContain("i_limit");
    const peak = ok(sizePowerRail({ ...base, peakAmps: 2.5 }));
    expect(peak.requirements.find((q) => q.paramKey === "i_limit")?.value).toBe(2.5);
    expect(peak.vin).toMatchObject({ min: 10.8, max: 13.2 });
  });

  it("honours a custom margin and computes the heat estimate", () => {
    const r = ok(sizePowerRail({ source: { kind: "usb_pd", volts: 20 }, railVolts: 12, loadAmps: 2, marginPct: 50 }));
    expect(r.vin).toMatchObject({ min: 19, max: 21 });
    expect(r.requirements.find((q) => q.paramKey === "i_out")?.value).toBe(3);
    expect(r.estimates.outputWatts).toBe(24);
    expect(r.estimates.lossWatts).toBeCloseTo(24 / 0.85 - 24, 2);
  });

  it("rejects invalid inputs with every reason", () => {
    const r = sizePowerRail({ source: { kind: "battery", chemistry: "li_ion", cells: 0 }, railVolts: 0, loadAmps: -1, peakAmps: 0.5 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(3); // cells, rail, load
    const peak = sizePowerRail({ source: { kind: "usb" }, railVolts: 3.3, loadAmps: 1, peakAmps: 0.5 });
    expect(peak.ok ? [] : peak.errors).toEqual(["Peak current must be at least the continuous load current."]);
    expect(inputRange({ kind: "dc_supply", volts: 12, tolerancePct: 150 })).toHaveProperty("error");
    expect(sizePowerRail({ source: { kind: "usb" }, railVolts: 3.3, loadAmps: 1, marginPct: -5 }).ok).toBe(false);
  });
});

describe("projects", () => {
  it("creates a named project and toggles the shortlist per subsystem", () => {
    const p = createProject("  quadcopter for aerial photos with long flight time  ", "multirotor-drone", "2026-12-03T00:00:00Z", "p1");
    expect(p.name).toBe("Quadcopter for aerial photos with long…");
    expect(p.idea).toBe("quadcopter for aerial photos with long flight time");
    const added = toggleShortlist(p, "c1", "imu", "2026-12-03T01:00:00Z");
    expect(isShortlisted(added, "c1", "imu")).toBe(true);
    expect(isShortlisted(added, "c1", "flight-controller")).toBe(false);
    expect(shortlistFor(added, "imu")).toEqual(["c1"]);
    expect(added.updatedAt).toBe("2026-12-03T01:00:00Z");
    expect(shortlistFor(toggleShortlist(added, "c1", "imu"), "imu")).toEqual([]);
    expect(p.shortlist).toEqual([]); // immutable
  });

  it("names blank ideas sensibly", () => {
    expect(nameFromIdea("   ")).toBe("Untitled project");
  });
});

describe("legacy adapter (temporary, until Task C)", () => {
  it("maps every seed record to a category schema and labels its specs", () => {
    for (const c of sampleComponents) {
      expect(categoryIdOf(c), c.id).toBeDefined();
      for (const key of Object.keys(c.specifications)) expect(specLabel(key), key).not.toMatch(/^[a-z]+[A-Z]/);
    }
  });

  it("only offers templates whose keys exist on that category's seed records", () => {
    for (const [categoryId, reqs] of Object.entries(CATEGORY_TEMPLATES)) {
      const parts = sampleComponents.filter((c) => categoryIdOf(c) === categoryId);
      expect(parts.length, categoryId).toBeGreaterThan(0);
      for (const r of reqs) expect(parts.some((p) => r.key in p.specifications), `${categoryId}.${r.key}`).toBe(true);
    }
  });

  it("wizard requirements evaluate the seed regulator with honest pass / fail / unknown", () => {
    const regulator = sampleComponents.find((c) => c.id === "sample-ti-tps54360")!;
    const design = ok(sizePowerRail({ source: { kind: "battery", chemistry: "li_ion", cells: 6 }, railVolts: 5, loadAmps: 3 }));
    const evalA = evaluateCandidate(regulator, legacyRequirementsFromDesign(design.requirements));
    const byKey = Object.fromEntries(evalA.evaluations.map((e) => [e.key, e.status]));
    expect(byKey).toMatchObject({ inputVoltageMin: "pass", inputVoltageMax: "pass", outputCurrent: "fail", outputVoltage: "unknown" });
    expect(evalA.status).toBe("disqualified"); // 3.5 A < 3.75 A required

    const lighter = ok(sizePowerRail({ source: { kind: "battery", chemistry: "li_ion", cells: 6 }, railVolts: 5, loadAmps: 2 }));
    const evalB = evaluateCandidate(regulator, legacyRequirementsFromDesign(lighter.requirements));
    expect(evalB.status).toBe("insufficient-data"); // output-range fact missing: unknown, never pass
  });
});
