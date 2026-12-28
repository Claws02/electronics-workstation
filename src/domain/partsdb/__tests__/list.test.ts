import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PARTS_LIST_FILES, PART_GROUPS, buildPartsList, parseLcscCatalog, parsePartsDb, renderPartsList, standardFields } from "..";

const ROOT = resolve(__dirname, "../../../..");
const read = (path: string) => readFileSync(resolve(ROOT, path), "utf8");

describe("data/list.json (the index other tools read the parts list through)", () => {
  it("is up to date (run `npm run parts:list`)", () => {
    expect(read("data/list.json")).toBe(renderPartsList());
  });

  it("names every data file, so no tool can miss one", () => {
    const onDisk = readdirSync(resolve(ROOT, "data")).filter((f) => f.endsWith(".jsonl")).sort();
    expect(PARTS_LIST_FILES.map((f) => f.name).sort()).toEqual(onDisk);
  });

  it("names every file the app itself bundles, and nothing the app leaves out", () => {
    const bundled = [read("src/data/partsDb.ts"), read("src/data/lcscCatalog.ts")]
      .flatMap((src) => [...src.matchAll(/data\/([\w-]+\.jsonl)\?raw/g)].map((m) => m[1]))
      .sort();
    expect(bundled).toEqual(PARTS_LIST_FILES.map((f) => f.name).sort());
  });

  it("says the right format for each file", () => {
    for (const f of PARTS_LIST_FILES) {
      const text = read(`data/${f.name}`);
      const errors = f.format === "rows" ? parsePartsDb(text).errors : parseLcscCatalog(text).errors;
      expect({ file: f.name, errors }).toEqual({ file: f.name, errors: [] });
    }
  });

  it("carries every group and standard field with its label", () => {
    const list = buildPartsList();
    expect(Object.keys(list.groups)).toEqual([...PART_GROUPS]);
    for (const g of PART_GROUPS) {
      expect({ ...list.groups[g].fields, ...list.common }).toEqual(Object.fromEntries(standardFields(g).map((f) => [f.k, f.label])));
    }
  });
});
