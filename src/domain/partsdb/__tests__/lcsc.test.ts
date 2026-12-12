import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { standardFields } from "../fields";
import {
  LCSC_COLUMNS, LCSC_GROUPS, filterLcsc, isLcscKey, lcscCoverage, lcscDatasheetUrl, lcscPriceAt, parseLcscCatalog, sortLcsc, type LcscPart
} from "../lcsc";
import {
  catalogHeader, catalogLine, classOf, confirmedBits, confirmedRange, descriptionChannel, descriptionRange, formatValue, groupForCategory,
  keepPart, mapSpecs, priceBreaks, renderAttr, shortDatasheet, siFormat, type LutAttr, type LutEntry
} from "../lcscMap";

/* Fixtures are attribute definitions copied from the jlcparts catalog of 2026-12-12 (attributes-lut.json). */
const A = (format: string, values: LutAttr["values"]): LutAttr => ({ format, values });
const cls = (c: string): LutEntry => ["Basic/Extended", A("${catalog class 1}", { "catalog class 1": [c, "identifier"] })];
const AO3400A: LutEntry[] = [
  ["Continuous Drain Current (Id)", A("${Id}", { Id: [5.7, "current"] })],
  ["Drain to Source Voltage", A("${Vds}", { Vds: [30.0, "voltage"] })],
  ["Total Gate Charge (Qg @ Vgs)", A("${charge} @ ${voltage}", { charge: [7.000000000000001e-9, "charge"], voltage: [10.0, "voltage"] })],
  ["Gate Threshold Voltage (Vgs(th) @ Id)", A("${Vgs} @ ${Id}", { Id: ["NaN", "current"], Vgs: [1.45, "voltage"] })],
  ["Operating Temperature", A("${temperature min} ~ ${temperature max}", { "temperature max": [150.0, "temperature"], "temperature min": [-55.0, "temperature"] })],
  ["Drain-Source On Resistance (RDS(on))", A("${Rds} @ ${Vgs}, ${Id}", { Id: ["NaN", "current"], Rds: [0.048, "resistance"], Vgs: [2.5, "voltage"] })],
  ["Type", A("${type 1}", { "type 1": ["N-Channel", "identifier"] })],
  ["VGS", A("${voltage min} ~ ${voltage max}", { "voltage max": [12.0, "voltage"], "voltage min": [-12.0, "voltage"] })],
  cls("Basic"),
  ["Package", A("${identifier}", { identifier: ["SOT-23", "identifier"] })],
  ["Manufacturer", A("${identifier}", { identifier: ["Alpha Omega Semicon", "identifier"] })]
];
const AMS1117: LutEntry[] = [
  ["Output Current", A("${current}", { current: [1.0, "current"] })],
  ["Output Voltage", A("${voltage}", { voltage: [3.3, "voltage"] })],
  ["Supply Voltage", A("${voltage}", { voltage: [15.0, "voltage"] })],
  ["Voltage Dropout", A("${voltage} @ ${current}", { current: [0.8, "current"], voltage: [1.1, "voltage"] })],
  ["Standby Current", A("${current}", { current: [0.005, "current"] })],
  ["Package", A("${identifier}", { identifier: ["SOT-223", "identifier"] })],
  cls("Basic")
];
const LDO_SUB = "Voltage Regulators - Linear, Low Drop Out (LDO) Regulators";

describe("rendering jlcparts values", () => {
  it("adds units and SI prefixes, and removes float noise", () => {
    expect(siFormat(0.048, "Ω")).toBe("48 mΩ");
    expect(siFormat(2.4835e9, "Hz")).toBe("2.4835 GHz");
    expect(formatValue([0.0048200000000000005, "current"])).toBe("4.82 mA");
    expect(formatValue([65536, "data_size"])).toBe("64 KB");
    expect(formatValue([270336, "data_size"])).toBe("264 KB");
    expect(formatValue([-40, "temperature"])).toBe("-40 °C");
    expect(formatValue([-96, "decibel_milliwatt"])).toBe("-96 dBm");
  });

  it("drops missing test conditions but keeps the value", () => {
    expect(renderAttr(AO3400A[5][1])).toBe("48 mΩ @ 2.5 V");
    expect(renderAttr(AO3400A[3][1])).toBe("1.45 V");
    expect(renderAttr(AO3400A[2][1])).toBe("7 nC @ 10 V");
    expect(renderAttr(AO3400A[4][1])).toBe("-55 °C ~ 150 °C");
  });

  it("returns nothing when the main value is missing or has no known unit", () => {
    expect(renderAttr(A("${Id}", { Id: ["NaN", "current"] }))).toBeUndefined();
    expect(renderAttr(A("${a min} ~ ${a max}", { "a min": [-16, "acceleration"], "a max": [16, "acceleration"] }))).toBeUndefined();
    expect(formatValue(["-", "identifier"])).toBeUndefined();
  });

  it("shows a missing range end as ? rather than inventing it", () => {
    expect(renderAttr(A("${voltage min} ~ ${voltage max}", { "voltage min": ["NaN", "voltage"], "voltage max": [30, "voltage"] }))).toBe("? ~ 30 V");
  });
});

describe("values confirmed from the seller description", () => {
  it("widens a single supply value to the description's range only when the ends match", () => {
    expect(descriptionRange("-40℃~+85℃ 12bit 20KB 2V~3.6V 32 Bit", 3.6, "V")).toBe("2 V ~ 3.6 V");
    expect(descriptionRange("1.221V~32.04V 3A", 32.04, "V")).toBe("1.221 V ~ 32.04 V");
    expect(descriptionRange("2V~3.6V", 5.5, "V")).toBeUndefined();
  });

  it("keeps g and dps ranges only when the description shows them", () => {
    const acc = A("${acceleration min} ~ ${acceleration max}", { "acceleration min": [-16, "acceleration"], "acceleration max": [16, "acceleration"] });
    expect(confirmedRange(acc, "I2C X,Y,Z ±16g ±2000dps", ["g"], "g")).toBe("±16 g");
    expect(confirmedRange(acc, "I2C X,Y,Z ±8g", ["g"], "g")).toBeUndefined();
    const res = A("${resolution}", { resolution: [12, "count"] });
    expect(confirmedBits(res, "-55℃~+125℃ 12bit 1uA")).toBe("12 bit");
    expect(confirmedBits(res, "-55℃~+125℃ 16bit")).toBeUndefined();
  });

  it("reads the channel type only when exactly one is named", () => {
    expect(descriptionChannel("1 P-Channel 14nC@10V 30V")).toBe("P-Channel");
    expect(descriptionChannel("1 N-channel 1.45V N-Channel SOT-23")).toBe("N-Channel");
    expect(descriptionChannel("N-Channel P-Channel complementary")).toBeUndefined();
  });
});

describe("mapping to standard fields", () => {
  it("maps a MOSFET to the mosfet fields, leaving gaps unknown", () => {
    const sp = mapSpecs("mosfet", AO3400A, "", "MOSFETs");
    expect(sp).toEqual({ pol: "N-Channel", vds: "30 V", id: "5.7 A", rds: "48 mΩ @ 2.5 V", vgsth: "1.45 V", qg: "7 nC @ 10 V", vgs: "-12 V ~ 12 V", pkg: "SOT-23", temp: "-55 °C ~ 150 °C" });
  });

  it("marks switching frequency n/a on a linear regulator and never calls standby current Iq", () => {
    const sp = mapSpecs("power", AMS1117, "", LDO_SUB);
    expect(sp.topo).toBe("Linear (LDO)");
    expect(sp.fsw).toBe("n/a");
    expect(sp.iq).toBeUndefined();
    expect(sp.sby).toBe("5 mA");
    expect(sp.drop).toBe("1.1 V @ 800 mA");
    expect(sp.temp).toBeUndefined();
  });

  it("marks gyro fields n/a on an accelerometer-only part", () => {
    const sp = mapSpecs("imu", [["Sensor Type", A("${default}", { default: ["Accelerometer", "string"] })]], "", "Accelerometers");
    expect(sp.gfs).toBe("n/a");
    expect(sp.gn).toBe("n/a");
    expect(sp.afs).toBeUndefined();
  });

  it("only emits keys the group's standard list (or the extras) knows", () => {
    for (const g of LCSC_GROUPS) for (const k of Object.keys(mapSpecs(g, [...AO3400A, ...AMS1117], "2V~3.6V", "x"))) expect(isLcscKey(g, k)).toBe(true);
  });
});

describe("selecting and building lines", () => {
  it("keeps Basic and Preferred whatever the stock, Extended only at the threshold", () => {
    expect(keepPart("B", 0, 20000)).toBe(true);
    expect(keepPart("P", 10, 20000)).toBe(true);
    expect(keepPart("E", 19999, 20000)).toBe(false);
    expect(keepPart("E", 20000, 20000)).toBe(true);
    expect(keepPart(undefined, 1e6, 20000)).toBe(false);
    expect(classOf(AO3400A)).toBe("B");
  });

  it("assigns groups by LCSC subcategory", () => {
    expect(groupForCategory("Transistors and Thyristors", "MOSFETs")).toBe("mosfet");
    expect(groupForCategory("IoT / Communication Modules", "Wi Fi Modules")).toBe("rf");
    expect(groupForCategory("Diodes", "Zener Diodes")).toBeUndefined();
  });

  it("cleans price breaks and shortens JLC datasheet links", () => {
    expect(priceBreaks([{ qFrom: 10, qTo: null, price: 0.5 }, { qFrom: 1, qTo: 9, price: 0.9212 }, { qFrom: 5, qTo: 9, price: 0 }])).toEqual([[1, 0.9212], [10, 0.5]]);
    expect(shortDatasheet("https://jlcpcb.com/api/file/downloadByFileSystemAccessId/8588905235738218496")).toBe("8588905235738218496");
    expect(shortDatasheet("https://www.ti.com/lit/ds/symlink/tps5430.pdf")).toBe("https://www.ti.com/lit/ds/symlink/tps5430.pdf");
    expect(shortDatasheet("http://insecure.example/x.pdf")).toBe("");
  });

  it("builds a line a parser accepts, and drops parts outside the rule", () => {
    const input = { lcsc: "C20917", mpn: "AO3400A", description: "", datasheet: null, price: [{ qFrom: 1, qTo: null, price: 0.0895 }], stock: 757862, attrs: AO3400A, category: "Transistors and Thyristors", subcategory: "MOSFETs" };
    const line = catalogLine(input, 20000);
    expect(line?.slice(0, 7)).toEqual(["C20917", "AO3400A", "Alpha Omega Semicon", "mosfet", "chip", "B", 757862]);
    const text = [JSON.stringify(catalogHeader("2026-12-12T18:48:07+00:00", "2026-12-12", 20000)), JSON.stringify(line)].join("\n");
    expect(parseLcscCatalog(text).errors).toEqual([]);
    const ext = [...AO3400A.filter(([n]) => n !== "Basic/Extended"), cls("Extended")];
    expect(catalogLine({ ...input, attrs: ext, stock: 5000 }, 20000)).toBeUndefined();
    expect(catalogLine({ ...input, category: "Diodes", subcategory: "Zener Diodes" }, 20000)).toBeUndefined();
  });
});

describe("parsing the catalog file", () => {
  const head = JSON.stringify(catalogHeader("2026-12-12T18:48:07+00:00", "2026-12-12", 20000));
  const good = ["C1", "X1", "Maker", "mosfet", "chip", "E", 25000, [[1, 0.1], [100, 0.05]], "", "MOSFETs", { vds: "30 V" }];

  it("rejects a bad header, placeholders, unknown keys, low-stock Extended parts and duplicates", () => {
    expect(parseLcscCatalog("{}\n").errors.length).toBeGreaterThan(0);
    const bad = (patch: (a: unknown[]) => void) => { const a = structuredClone(good); patch(a); return parseLcscCatalog(`${head}\n${JSON.stringify(a)}`).errors.map((e) => e.message).join(" | "); };
    expect(bad((a) => { a[10] = { vds: "NaN V" }; })).toMatch(/placeholder/);
    expect(bad((a) => { a[10] = { colour: "red" }; })).toMatch(/isn't a standard field/);
    expect(bad((a) => { a[6] = 100; })).toMatch(/below the 20000 threshold/);
    expect(bad((a) => { a[7] = [[100, 0.05], [1, 0.1]]; })).toMatch(/rising quantities/);
    expect(parseLcscCatalog(`${head}\n${JSON.stringify(good)}\n${JSON.stringify(good)}`).errors[0].message).toBe("duplicate LCSC code");
  });

  it("prices, filters and sorts", () => {
    const p = (lcsc: string, c: LcscPart["cls"], stk: number, br: [number, number][], sp: Record<string, string> = {}): LcscPart => ({ lcsc, mpn: lcsc, mfr: "M", grp: "mosfet", kind: "chip", cls: c, stk, br, ds: "", cat: "MOSFETs", sp });
    const a = p("C1", "E", 30000, [[1, 0.2], [100, 0.1]], { vds: "30 V", pol: "N-Channel" });
    const b = p("C2", "B", 1000, [[10, 0.05]]);
    const c = p("C3", "P", 50000, [[1, 0.3]]);
    expect(lcscPriceAt(a, 1)).toEqual({ price: 0.2, atQty: 1 });
    expect(lcscPriceAt(a, 250)).toEqual({ price: 0.1, atQty: 100 });
    expect(lcscPriceAt(b, 1)).toBeUndefined();
    expect(sortLcsc([a, b, c], "class").map((x) => x.lcsc)).toEqual(["C2", "C3", "C1"]);
    expect(sortLcsc([a, b, c], "price").map((x) => x.lcsc)).toEqual(["C1", "C3", "C2"]);
    expect(filterLcsc([a, b, c], { text: "n-channel 30" }).map((x) => x.lcsc)).toEqual(["C1"]);
    expect(filterLcsc([a, b, c], { cls: ["B", "P"] }).map((x) => x.lcsc)).toEqual(["C2", "C3"]);
    expect(lcscCoverage(a)).toMatchObject({ known: 2, total: standardFields("mosfet").length });
    expect(lcscDatasheetUrl({ ...a, ds: "123" }, { dsBase: "https://jlcpcb.com/x/" })).toBe("https://jlcpcb.com/x/123");
  });
});

describe("data/lcsc.jsonl (the real catalog tier)", () => {
  const path = resolve(__dirname, "../../../../data/lcsc.jsonl");
  const text = readFileSync(path, "utf8");
  const cat = parseLcscCatalog(text);
  const byCode = (c: string) => cat.parts.find((p) => p.lcsc === c);

  it("parses cleanly with a valid header", () => {
    expect(cat.errors).toEqual([]);
    expect(cat.header?.cols).toEqual(LCSC_COLUMNS);
    expect(cat.parts.length).toBeGreaterThan(500);
  });

  it("stays compact and sorted by LCSC code", () => {
    expect(cat.bytes).toBeLessThan(600 * 1024);
    const nums = cat.parts.map((p) => Number(p.lcsc.slice(1)));
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
  });

  it("covers only the seven standard-field groups and keeps Basic and Preferred parts", () => {
    expect(new Set(cat.parts.map((p) => p.grp))).toEqual(new Set(LCSC_GROUPS));
    expect(cat.parts.filter((p) => p.cls !== "E").length).toBeGreaterThan(50);
  });

  it("matches values read from the catalog in this build", () => {
    expect(byCode("C20917")).toMatchObject({ mpn: "AO3400A", cls: "B", grp: "mosfet" });
    expect(byCode("C20917")?.sp).toMatchObject({ vds: "30 V", rds: "48 mΩ @ 2.5 V", pol: "N-Channel" });
    expect(byCode("C6186")?.sp).toMatchObject({ vout: "3.3 V", fsw: "n/a", sby: "5 mA" });
    expect(byCode("C8734")?.sp).toMatchObject({ core: "ARM Cortex-M3", vdd: "2 V ~ 3.6 V", flash: "64 KB" });
    expect(byCode("C24112")?.sp).toMatchObject({ gfs: "±2000 °/s", afs: "±16 g" });
  });

  it("leaves the hand-checked parts file small and separate", () => {
    const small = readFileSync(resolve(__dirname, "../../../../data/parts.jsonl"), "utf8");
    expect(new TextEncoder().encode(small).length).toBeLessThan(100 * 1024);
    expect(small).not.toContain("ciw-lcsc");
  });
});
