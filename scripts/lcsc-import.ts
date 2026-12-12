/**
 * Builds data/lcsc.jsonl (the bulk LCSC tier) from the jlcparts catalog
 * (https://yaqwsx.github.io/jlcparts/). Keeps JLC Basic and Preferred parts, and
 * Extended parts with at least --min-stock in stock, in the seven groups that have
 * standard fields. Mapping rules: src/domain/partsdb/lcscMap.ts.
 *
 *   npm run lcsc:import                     # download into .cache/jlcparts, then build
 *   npm run lcsc:import -- --offline        # build from what's already in the cache
 *   npm run lcsc:import -- --min-stock 5000
 *
 * Downloads use curl so the session's HTTPS proxy applies. Every shard is checked
 * against the sha256 in the jlcparts manifest before it's read.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { LCSC_GROUPS, parseLcscCatalog } from "../src/domain/partsdb/lcsc";
import { LCSC_SOURCES, catalogHeader, catalogLine, type JlcPriceBreak, type LutAttr, type LutEntry } from "../src/domain/partsdb/lcscMap";

const BASE = "https://yaqwsx.github.io/jlcparts/data/";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const cache = resolve(root, opt("--cache") ?? ".cache/jlcparts");
const minStock = Number(opt("--min-stock") ?? 20000);
const offline = args.includes("--offline");
const outPath = join(root, "data/lcsc.jsonl");
if (!Number.isInteger(minStock) || minStock < 0) throw new Error("--min-stock must be a whole number");

mkdirSync(cache, { recursive: true });

function fetchTo(name: string, fresh = false): string {
  const path = join(cache, name);
  if (!offline && (fresh || !existsSync(path))) execFileSync("curl", ["-sSf", "--retry", "3", "-o", path, BASE + name], { stdio: "inherit" });
  if (!existsSync(path)) throw new Error(`${name} isn't in ${cache}; run without --offline`);
  return path;
}

interface ManifestCategory { id: number; category: string; subcategory: string; shards: string[] }
interface Manifest { created: string; categories: ManifestCategory[]; files: Record<string, { sha256: string }>; attributesLut: string }

const manifest = JSON.parse(readFileSync(fetchTo("manifest.json", true), "utf8")) as Manifest;

function checked(name: string): Buffer {
  const path = fetchTo(name);
  const buf = readFileSync(path);
  const want = manifest.files[name]?.sha256;
  const got = createHash("sha256").update(buf).digest("hex");
  if (want !== got) {
    if (offline) throw new Error(`${name}: checksum doesn't match the manifest`);
    execFileSync("curl", ["-sSf", "--retry", "3", "-o", path, BASE + name], { stdio: "inherit" });
    return checked(name);
  }
  return buf;
}

const lut = JSON.parse(gunzipSync(checked(manifest.attributesLut)).toString("utf8")) as Array<[string, LutAttr]>;

const wanted = new Set(Object.values(LCSC_SOURCES).flat());
const cats = manifest.categories.filter((c) => wanted.has(`${c.category}|${c.subcategory}`));
const missing = [...wanted].filter((k) => !cats.some((c) => `${c.category}|${c.subcategory}` === k));
if (missing.length) console.warn(`Not in this catalog build (skipped): ${missing.join("; ")}`);
const catById = new Map(manifest.categories.map((c) => [c.id, c]));

const lines: unknown[][] = [];
let scanned = 0;
for (const cat of cats) {
  for (const shard of cat.shards) {
    const text = gunzipSync(checked(shard)).toString("utf8").split("\n").filter((l) => l.trim());
    const col = JSON.parse(text[0]) as Record<string, number>;
    for (const raw of text.slice(1)) {
      const r = JSON.parse(raw) as unknown[];
      scanned++;
      const sub = catById.get(r[col.subcategory] as number) ?? cat;
      const attrs: LutEntry[] = ((r[col.attributes] as number[]) ?? []).map((i) => lut[i]).filter(Boolean);
      const line = catalogLine({
        lcsc: r[col.lcsc] as string, mpn: r[col.mfr] as string, description: (r[col.description] as string) ?? "",
        datasheet: r[col.datasheet] as string | null, price: r[col.price] as JlcPriceBreak[] | null, stock: r[col.stock] as number | null,
        attrs, category: sub.category, subcategory: sub.subcategory
      }, minStock);
      if (line) lines.push(line);
    }
  }
}

const num = (l: unknown[]) => Number(String(l[0]).slice(1));
lines.sort((a, b) => num(a) - num(b));
const header = catalogHeader(manifest.created, manifest.created.slice(0, 10), minStock);
const out = [JSON.stringify(header), ...lines.map((l) => JSON.stringify(l))].join("\n") + "\n";

const check = parseLcscCatalog(out);
if (check.errors.length) {
  console.error(`${check.errors.length} problem(s); nothing written:\n` + check.errors.slice(0, 20).map((e) => `  line ${e.line} ${e.id ?? ""}: ${e.message}`).join("\n"));
  process.exit(1);
}
writeFileSync(outPath, out);

const table = LCSC_GROUPS.map((g) => {
  const ps = check.parts.filter((p) => p.grp === g);
  return `  ${g.padEnd(13)} ${String(ps.length).padStart(5)}  (B ${ps.filter((p) => p.cls === "B").length}, P ${ps.filter((p) => p.cls === "P").length}, E ${ps.filter((p) => p.cls === "E").length})`;
}).join("\n");
console.log(`Scanned ${scanned} parts in ${cats.length} subcategories; kept ${check.parts.length} (catalog built ${manifest.created}).\n${table}\nWrote data/lcsc.jsonl (${Math.round(check.bytes / 1024)} KB).`);
