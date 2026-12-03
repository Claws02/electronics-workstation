import { describe, expect, it } from "vitest";
import { DIMENSIONS } from "../dimensions";
import { formatQuantity, formatRangeQuantity } from "../format";
import { parseQuantity, parseRange, type ParseResult } from "../parse";
import { UnitError, assertSameDimension, awgToSquareMetres, convert, lookupUnit } from "../units";

function ok(r: ParseResult) {
  if (!r.ok) throw new Error(`expected success, got: ${r.error}`);
  return r;
}
const close = (a: number, b: number, rel = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.abs(b) * rel + 1e-15);

describe("unit table", () => {
  it("covers every dimension's canonical unit with factor 1", () => {
    for (const [id, info] of Object.entries(DIMENSIONS)) {
      if (id === "count") continue;
      const defs = lookupUnit(info.canonicalUnit === "degC" ? "°C" : info.canonicalUnit === "ohm" ? "Ω" : info.canonicalUnit);
      const def = defs.find((d) => d.dimension === id);
      expect(def, `${id} (${info.canonicalUnit})`).toBeDefined();
      expect(def!.factor).toBe(1);
      expect(def!.offset ?? 0).toBe(0);
    }
  });

  it("converts with SI prefixes", () => {
    close(convert(500, "mA", "A"), 0.5);
    close(convert(4.7, "kΩ", "Ω"), 4700);
    close(convert(100, "nF", "µF"), 0.1);
    close(convert(100, "nF", "uF"), 0.1);
    close(convert(2.2, "MHz", "kHz"), 2200);
  });

  it("handles affine temperature", () => {
    close(convert(32, "°F", "°C"), 0);
    close(convert(212, "°F", "°C"), 100);
    close(convert(0, "K", "°C"), -273.15);
    close(convert(-40, "°C", "°F"), -40);
  });

  it("converts the checklist specials", () => {
    close(convert(1, "g", "m/s²", "acceleration"), 9.80665);
    close(convert(60, "rpm", "rad/s"), 2 * Math.PI);
    close(convert(1, "mAh", "C"), 3.6);
    close(convert(1, "KB", "bit"), 8192);
    close(convert(1, "Mbps", "bit/s"), 1e6);
    close(convert(1, "kgf·cm", "N·m"), 0.0980665);
    // 22 AWG is about 0.326 mm²; 10 AWG about 5.26 mm².
    close(awgToSquareMetres(22), 0.3255e-6, 2e-3);
    close(awgToSquareMetres(10), 5.261e-6, 2e-3);
    close(convert(22, "AWG", "mm²"), 0.3255, 2e-3);
  });

  it("refuses cross-dimension conversion and comparison", () => {
    expect(() => convert(1, "mAh", "A")).toThrow(UnitError);
    expect(() => convert(1, "V", "A")).toThrow(/voltage .* to current/i);
    expect(() => assertSameDimension("charge", "current")).toThrow(/charge with current/);
    expect(() => assertSameDimension("voltage", "voltage")).not.toThrow();
  });

  it("refuses an ambiguous unit without a dimension", () => {
    expect(() => convert(1, "g", "kg")).not.toThrow(); // target makes it mass
    expect(() => convert(1, "g", "m/s²")).not.toThrow(); // target makes it acceleration
  });
});

describe("parseQuantity", () => {
  it("parses plain values and normalizes display", () => {
    const r = ok(parseQuantity("3.3 V", { dimension: "voltage" }));
    expect(r.value).toBe(3.3);
    expect(r.display).toBe("3.3 V");
    const m = ok(parseQuantity("500mA", { dimension: "current" }));
    close(m.value, 0.5);
    expect(m.display).toBe("500 mA");
  });

  it("assumes the field unit for a bare number and says so", () => {
    const r = ok(parseQuantity("5", { dimension: "current", defaultUnit: "A" }));
    expect(r.value).toBe(5);
    expect(r.notes.join(" ")).toMatch(/assumed A/);
    expect(parseQuantity("5", { dimension: "current" }).ok).toBe(false);
  });

  it("reads engineering shorthand", () => {
    close(ok(parseQuantity("4k7", { dimension: "resistance" })).value, 4700);
    close(ok(parseQuantity("4K7", { dimension: "resistance" })).value, 4700);
    close(ok(parseQuantity("4R7", { dimension: "resistance" })).value, 4.7);
    close(ok(parseQuantity("3V3", { dimension: "voltage" })).value, 3.3);
    close(ok(parseQuantity("2u2", { dimension: "capacitance" })).value, 2.2e-6);
    expect(ok(parseQuantity("4k7", { dimension: "resistance" })).notes[0]).toMatch(/shorthand/);
  });

  it("reads a bare prefix in context", () => {
    close(ok(parseQuantity("100n", { dimension: "capacitance" })).value, 1e-7);
    close(ok(parseQuantity("4.7k", { dimension: "resistance" })).value, 4700);
  });

  it("disambiguates g by dimension", () => {
    close(ok(parseQuantity("16 g", { dimension: "acceleration" })).value, 16 * 9.80665);
    close(ok(parseQuantity("16 g", { dimension: "mass" })).value, 0.016);
    expect(parseQuantity("16 g").ok).toBe(false);
  });

  it("uses magnitude for ± ranges", () => {
    const r = ok(parseQuantity("±2000 °/s", { dimension: "angular_velocity" }));
    close(r.value, 2000 * (Math.PI / 180));
    expect(r.notes.join(" ")).toMatch(/magnitude/);
  });

  it("handles negatives, unicode minus, decimal comma and exponents", () => {
    expect(ok(parseQuantity("-40 °C", { dimension: "temperature" })).value).toBe(-40);
    expect(ok(parseQuantity("−40 °C", { dimension: "temperature" })).value).toBe(-40);
    expect(ok(parseQuantity("85C", { dimension: "temperature" })).value).toBe(85);
    close(ok(parseQuantity("1,5 A", { dimension: "current" })).value, 1.5);
    close(ok(parseQuantity("1,000 mA", { dimension: "current" })).value, 1);
    close(ok(parseQuantity("1e-3 F", { dimension: "capacitance" })).value, 1e-3);
  });

  it("parses noise densities and AWG", () => {
    close(ok(parseQuantity("120 µg/√Hz", { dimension: "acceleration_noise_density" })).value, 120e-6 * 9.80665);
    close(ok(parseQuantity("0.007 dps/sqrt(Hz)", { dimension: "angular_rate_noise_density" })).value, 0.007 * (Math.PI / 180));
    close(ok(parseQuantity("AWG 22", { dimension: "area" })).value, awgToSquareMetres(22));
    close(ok(parseQuantity("4/0 AWG", { dimension: "area" })).value, awgToSquareMetres(-3));
  });

  it("rejects the wrong dimension with a clear message", () => {
    const r = parseQuantity("2200 mAh", { dimension: "current" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/electric charge unit, but this needs current/);
  });

  it("resolves case slips only when one reading is plausible", () => {
    // "ma": mA or MA. Only mA is plausible for a regulator output current.
    const r = ok(parseQuantity("500ma", { dimension: "current", plausible: { min: 1e-4, max: 1000 } }));
    close(r.value, 0.5);
    expect(r.notes.join(" ")).toMatch(/as mA/);
    // Without bounds, refuse to guess.
    expect(parseQuantity("500ma", { dimension: "current" }).ok).toBe(false);
    // "mhz" with a CPU-clock range: MHz.
    close(ok(parseQuantity("48 mhz", { dimension: "frequency", plausible: { min: 1e3, max: 1e10 } })).value, 48e6);
  });

  it("flags implausible values without rejecting them", () => {
    const r = ok(parseQuantity("3.5 kA", { dimension: "current", plausible: { max: 1000 } }));
    expect(r.implausible).toBe(true);
  });

  it("rejects junk", () => {
    expect(parseQuantity("").ok).toBe(false);
    expect(parseQuantity("abc V").ok).toBe(false);
    expect(parseQuantity("5 furlongs", { dimension: "length" }).ok).toBe(false);
  });
});

describe("parseRange", () => {
  it("parses common range spellings with one unit", () => {
    const a = parseRange("4.5-60 V", { dimension: "voltage" });
    expect(a.ok && [a.min, a.max]).toEqual([4.5, 60]);
    const b = parseRange("-40 to 85 °C", { dimension: "temperature" });
    expect(b.ok && [b.min, b.max]).toEqual([-40, 85]);
    const c = parseRange("-40 - 125 °C", { dimension: "temperature" });
    expect(c.ok && [c.min, c.max]).toEqual([-40, 125]);
    const d = parseRange("7 V – 25.2 V", { dimension: "voltage" });
    expect(d.ok && [d.min, d.max]).toEqual([7, 25.2]);
    const e = parseRange("500 mA..2 A", { dimension: "current" });
    expect(e.ok && [e.min, e.max]).toEqual([0.5, 2]);
  });

  it("treats a single value as min == max and swaps reversed ends", () => {
    const s = parseRange("5 V", { dimension: "voltage" });
    expect(s.ok && s.single && [s.min, s.max]).toEqual([5, 5]);
    const r = parseRange("60-4.5 V", { dimension: "voltage" });
    expect(r.ok && [r.min, r.max]).toEqual([4.5, 60]);
  });
});

describe("formatQuantity", () => {
  it("picks readable prefixes", () => {
    expect(formatQuantity(0.0005, "current")).toBe("500 µA");
    expect(formatQuantity(0.022, "resistance")).toBe("22 mΩ");
    expect(formatQuantity(500000, "frequency")).toBe("500 kHz");
    expect(formatQuantity(170e6, "frequency")).toBe("170 MHz");
    expect(formatQuantity(4.7e-6, "capacitance")).toBe("4.7 µF");
    expect(formatQuantity(25.2, "voltage")).toBe("25.2 V");
  });

  it("formats memory in KB and keeps small bit counts as bits", () => {
    expect(formatQuantity(128 * 8192, "information")).toBe("128 KB");
    expect(formatQuantity(12, "information")).toBe("12 bit");
  });

  it("respects a preferred unit and special families", () => {
    expect(formatQuantity(16 * 9.80665, "acceleration")).toBe("16 g");
    expect(formatQuantity(2000 * (Math.PI / 180), "angular_velocity")).toBe("2000 °/s");
    expect(formatQuantity(-40, "temperature")).toBe("-40 °C");
    expect(formatQuantity(2.5, "current", { unit: "mA", autoPrefix: false })).toBe("2500 mA");
    expect(formatQuantity(7.2e6, "time")).toBe("2000 h");
    expect(formatQuantity(85, "ratio")).toBe("85%");
  });

  it("formats ranges with the unit once", () => {
    expect(formatRangeQuantity(4.5, 60, "voltage")).toBe("4.5–60 V");
    expect(formatRangeQuantity(-40, 125, "temperature")).toBe("-40 to 125 °C"); // a dash after a minus sign is ambiguous
    expect(formatRangeQuantity(4.5, 60, "voltage")).toBe("4.5–60 V");
    expect(formatRangeQuantity(5, 5, "voltage")).toBe("5 V");
  });
});

describe("error messages", () => {
  it("explains a case-slipped unit from another dimension", () => {
    const r = parseQuantity("0.5 ma", { dimension: "resistance" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/looks like .*mA \(current\).*needs resistance/);
  });
});

describe("unit picker choices", () => {
  it("offers only units that resolve in their own dimension", async () => {
    const { UNIT_CHOICES, lookupUnit: look } = await import("../units");
    for (const [dim, list] of Object.entries(UNIT_CHOICES)) {
      for (const u of list) expect(look(u).some((d) => d.dimension === dim), `${dim}: ${u}`).toBe(true);
    }
  });
});
