import { describe, expect, it } from "vitest";
import { buildCatalog } from "../catalog";
import { DATASHEET_TAG, datasheetParts } from "../datasheetParts";

describe("datasheet-transcribed parts", () => {
  it("has 10 parts that pass schema validation and join the catalog", () => {
    expect(datasheetParts).toHaveLength(10);
    const ids = new Set(buildCatalog([]).components.map((c) => c.id));
    for (const p of datasheetParts) expect(ids.has(p.id)).toBe(true);
  });

  it("keeps provenance on every value: a PDF source with revision, the source id, and unverified confidence", () => {
    for (const p of datasheetParts) {
      expect(p.tags).toContain(DATASHEET_TAG);
      expect(p.sources).toHaveLength(1);
      expect(p.sources[0]).toMatchObject({ sourceType: "datasheet" });
      expect(p.sources[0].url).toMatch(/^https:\/\/.+\.pdf$/);
      expect(p.sources[0].documentRevision).toBeTruthy();
      expect(p.datasheetUrl).toBe(p.sources[0].url);
      for (const vals of Object.values(p.specifications)) for (const sv of vals) {
        expect(sv.sourceId).toBe(p.sources[0].id);
        expect(sv.confidence).toBe("unverified");
      }
    }
  });

  it("says where each number came from (page note or derivation)", () => {
    for (const p of datasheetParts) for (const [key, vals] of Object.entries(p.specifications)) {
      const numeric = vals.filter((v) => typeof v.value === "number");
      // A min/typ/max group shares one note on its first value; at least one value per group carries it.
      if (numeric.length) expect(numeric.some((v) => /p\.\d|Derived from p\.\d/.test(v.note ?? "")), `${p.manufacturerPartNumber} ${key}`).toBe(true);
    }
  });

  it("records P-channel ratings as magnitudes, with the gate window signed", () => {
    const p = datasheetParts.find((x) => x.manufacturerPartNumber === "CSD25402Q3A")!;
    expect(p.specifications.v_ds[0].value).toBe(20);
    expect(p.specifications.v_gs.map((v) => v.value)).toEqual([-12, 12]);
  });

  it("keeps R_DS(on) at each stated gate voltage and temperature separately (never collapsed)", () => {
    const fdmc = datasheetParts.find((x) => x.manufacturerPartNumber === "FDMC8010")!;
    const max = fdmc.specifications.r_ds_on.filter((v) => v.qualifier === "max");
    expect(max.map((v) => [v.conditions?.v_gs, v.conditions?.t_j])).toEqual([[10, 25], [4.5, 25], [10, 125]]);
    expect(max.map((v) => Math.round((v.value as number) * 1e5) / 100)).toEqual([1.3, 1.8, 2]); // mΩ
  });
});
