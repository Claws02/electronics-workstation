import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { schemaRegistry } from "../../schema";
import {
  EMPTY_PROGRESS,
  MAX_ROW_BYTES,
  autoQuiz,
  buildQuiz,
  combinePartsDbs,
  coverage,
  fieldLabel,
  priceAt,
  quizFor,
  standardFields,
  completeCard,
  currentStreak,
  deckOrder,
  filterRows,
  formatPrice,
  freshness,
  latestOffers,
  leadWeeks,
  level,
  newerInCategory,
  normId,
  offerHistory,
  parsePartsDb,
  readProgress,
  sortRows,
  unitPrice,
  validateRow,
  type PartRow
} from "..";

const DB_PATH = resolve(__dirname, "../../../../data/parts.jsonl");
const WATCH_PATH = resolve(__dirname, "../../../../data/watch.jsonl");
/** The watch file grows every week; past this, decide whether to prune old watch rows. */
const WATCH_FILE_LIMIT = 512 * 1024;
const known = (id: string) => schemaRegistry.latest(id) !== undefined;

function row(extra: Partial<PartRow> = {}): PartRow {
  const base: PartRow = {
    id: "acme-x1",
    mpn: "X1",
    mfr: "Acme",
    grp: "mcu",
    kind: "chip",
    what: "A test microcontroller.",
    st: "orderable",
    seen: "2026-12-01",
    chk: "2026-12-01",
    o: "watch",
    src: ["https://example.com/x1"],
    sp: [["Core", "Cortex-M0+ at 48 MHz", "f", 0], ["Flash", "64 KB", "f", 0]],
    use: ["Blink an LED"]
  };
  return { ...base, ...extra };
}

describe("data/parts.jsonl + data/watch.jsonl (the real database)", () => {
  const handText = readFileSync(DB_PATH, "utf8");
  const watchText = readFileSync(WATCH_PATH, "utf8");
  const hand = parsePartsDb(handText, known);
  const watch = parsePartsDb(watchText, known);
  const db = combinePartsDbs([{ name: "parts.jsonl", db: hand }, { name: "watch.jsonl", db: watch }]);

  it("parses with no errors", () => {
    expect(db.errors).toEqual([]);
    expect(db.rows.length).toBeGreaterThanOrEqual(15);
  });

  it("keeps every row compact", () => {
    for (const line of (handText + watchText).split("\n").filter(Boolean)) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(MAX_ROW_BYTES);
  });

  it("keeps watch rows in watch.jsonl and hand-made rows in parts.jsonl", () => {
    expect(hand.rows.filter((r) => r.o === "watch").map((r) => r.id)).toEqual([]);
    expect(watch.rows.filter((r) => r.o !== "watch").map((r) => r.id)).toEqual([]);
    expect(watch.rows.length).toBeGreaterThan(0);
  });

  it("keeps the watch file under its size limit", () => {
    expect(new TextEncoder().encode(watchText).length).toBeLessThan(WATCH_FILE_LIMIT);
  });

  it("has go-to parts to compare new ones against", () => {
    expect(db.rows.filter((r) => r.o === "base").length).toBeGreaterThanOrEqual(6);
  });

  it("gives every part a quiz of at least 2 questions (hand-written or made from its fields)", () => {
    for (const r of db.rows) expect(quizFor(r, db.rows).length, r.id).toBeGreaterThanOrEqual(2);
  });

  it("records go-to parts with the standard keys, a datasheet and a dated price", () => {
    for (const r of db.rows.filter((x) => x.o === "base")) {
      const keys = new Set(standardFields(r.grp).map((f) => f.k));
      const std = r.sp.filter((s) => keys.has(s[0])).length;
      expect(std, r.id).toBeGreaterThanOrEqual(Math.min(4, keys.size));
      expect(r.ds, `${r.id} datasheet`).toBeDefined();
      if (r.st !== "eol") expect((r.buy ?? []).length, `${r.id} offers`).toBeGreaterThan(0);
    }
  });

  it("sorts each file's rows by id so diffs stay small", () => {
    for (const f of [hand, watch]) {
      const ids = f.rows.map((r) => r.id);
      expect(ids).toEqual([...ids].sort());
    }
  });
});

describe("validateRow", () => {
  it("accepts a well-formed row", () => {
    expect(validateRow(row())).toEqual([]);
  });

  it("rejects a mismatched id, bad enums and bad dates", () => {
    const e = validateRow(row({ id: "wrong", grp: "toaster" as never, seen: "12/01/2026" }));
    expect(e.some((m) => m.startsWith("id should be acme-x1"))).toBe(true);
    expect(e.some((m) => m.startsWith("grp must be"))).toBe(true);
    expect(e.some((m) => m.startsWith("seen must be"))).toBe(true);
  });

  it("rejects non-https sources and spec tuples pointing past src", () => {
    const e = validateRow(row({ src: ["http://example.com"], sp: [["Core", "M0+", "f", 3], ["Flash", "64 KB", "x" as never, 0]] }));
    expect(e).toContain("src[0] must be an https URL");
    expect(e).toContain("sp[0] must be [label, value, f|p|c, src index]");
    expect(e).toContain("sp[1] must be [label, value, f|p|c, src index]");
  });

  it("checks offers", () => {
    const e = validateRow(row({ buy: [{ v: "DigiKey", p: -1, cur: "dollars", at: "2026-12-01", l: "f", s: 0 }, { v: "LCSC", at: "2026-12-01", l: "f", s: 0 }] }));
    expect(e).toContain("buy[0].p must be a positive number");
    expect(e).toContain("buy[0].cur must be a 3-letter currency code");
    expect(e).toContain("buy[1] has no price, lead time or stock");
  });

  it("refuses a quiz answer the row can't back up", () => {
    const e = validateRow(row({ q: [["Flash size?", "128 KB", "64 KB", "32 KB"]] }));
    expect(e.some((m) => m.includes("isn't in the row's specs"))).toBe(true);
    expect(validateRow(row({ q: [["Flash size?", "64 KB", "128 KB", "32 KB"]] }))).toEqual([]);
  });

  it("checks ws against the workstation's categories", () => {
    expect(validateRow(row({ ws: "microcontroller" }), known)).toEqual([]);
    expect(validateRow(row({ ws: "flux-capacitor" }), known)).toContain('ws "flux-capacitor" is not a workstation category');
  });
});

describe("combinePartsDbs", () => {
  it("joins files, keeps the first copy of an id and names the file in each issue", () => {
    const a = parsePartsDb([JSON.stringify(row()), "{nope"].join("\n"));
    const b = parsePartsDb([JSON.stringify(row()), JSON.stringify(row({ id: "acme-x2", mpn: "X2" }))].join("\n"));
    const db = combinePartsDbs([{ name: "parts.jsonl", db: a }, { name: "watch.jsonl", db: b }]);
    expect(db.rows.map((r) => r.id)).toEqual(["acme-x1", "acme-x2"]);
    expect(db.errors.map((e) => e.message)).toEqual(["parts.jsonl: not valid JSON", "watch.jsonl: duplicate id (already in an earlier file)"]);
    expect(db.bytes).toBe(a.bytes + b.bytes);
  });
});

describe("parsePartsDb", () => {
  it("reports bad JSON, duplicates and oversize rows without dropping good ones", () => {
    const good = JSON.stringify(row());
    const big = JSON.stringify(row({ id: "acme-x2", mpn: "X2", what: "x".repeat(MAX_ROW_BYTES) }));
    const db = parsePartsDb([good, "{nope", good, big].join("\n"));
    expect(db.rows.map((r) => r.id)).toEqual(["acme-x1", "acme-x2"]);
    expect(db.errors.map((e) => e.message)).toEqual(["not valid JSON", "duplicate id", `row is ${new TextEncoder().encode(big).length} bytes (limit ${MAX_ROW_BYTES})`]);
  });

  it("warns when no spec comes from the maker", () => {
    const db = parsePartsDb(JSON.stringify(row({ sp: [["Core", "M0+", "p", 0], ["Flash", "64 KB", "c", 0]] })));
    expect(db.errors).toEqual([]);
    expect(db.warnings).toHaveLength(1);
  });

  it("normalises ids like the Python watch does", () => {
    expect(normId("Nordic Semiconductor", "nRF52840-QIAA-R")).toBe("nordic-semiconductor-nrf52840-qiaa-r");
  });
});

describe("cost and lead time", () => {
  const r = row({
    buy: [
      { v: "DigiKey", p: 5, cur: "USD", q: 1, lt: 16, at: "2026-10-01", l: "f", s: 0 },
      { v: "DigiKey", p: 4.5, cur: "USD", q: 1, lt: 20, at: "2026-12-01", l: "f", s: 0 },
      { v: "LCSC", p: 3, cur: "USD", at: "2026-12-05", l: "f", s: 0 },
      { v: "Mouser", p: 4.9, cur: "USD", q: 1, lt: 12, at: "2026-11-20", l: "f", s: 0, c: 1 }
    ]
  });

  it("keeps the newest snapshot per seller and the history behind it", () => {
    expect(latestOffers(r).map((o) => `${o.v}@${o.at}`)).toEqual(["LCSC@2026-12-05", "DigiKey@2026-12-01", "Mouser@2026-11-20"]);
    expect(offerHistory(r, "DigiKey").map((o) => o.p)).toEqual([4.5, 5]);
  });

  it("uses only quantity-1 prices for the unit price and the shortest current lead", () => {
    expect(unitPrice(r)?.v).toBe("DigiKey");
    expect(leadWeeks(r)).toBe(12);
    expect(unitPrice(row())).toBeUndefined();
    expect(leadWeeks(row())).toBeUndefined();
  });

  it("flags stale and cached snapshots", () => {
    const [lcsc, dk, mouser] = latestOffers(r);
    expect(freshness(lcsc, "2026-12-05")).toMatchObject({ stale: false, label: "read today" });
    expect(freshness(dk, "2027-01-15").stale).toBe(true);
    expect(freshness(mouser, "2026-11-20")).toMatchObject({ stale: true, label: "cached copy, age unknown" });
  });

  it("formats prices honestly", () => {
    expect(formatPrice({ v: "LCSC", p: 3.1542, cur: "USD", at: "2026-12-12", l: "f", s: 0 })).toBe("from $3.1542");
    expect(formatPrice({ v: "DK", p: 4.46, cur: "GBP", q: 1, at: "2026-12-12", l: "f", s: 0 })).toBe("£4.46");
    expect(formatPrice({ v: "AMD", p: 2599, cur: "USD", q: 1, at: "2026-12-12", l: "f", s: 0 })).toBe("$2,599");
    expect(formatPrice({ v: "X", p: 9, cur: "JPY", q: 100, at: "2026-12-12", l: "f", s: 0 })).toBe("9 JPY @ 100");
    expect(formatPrice({ v: "X", lt: 4, at: "2026-12-12", l: "f", s: 0 })).toBe("no price");
    expect(formatPrice({ v: "X", p: 154.5, cur: "USD", q: 1, at: "2026-12-12", l: "f", s: 0 })).toBe("$154.50");
    expect(formatPrice({ v: "X", p: 1.146, cur: "USD", at: "2026-12-12", l: "f", s: 0 })).toBe("from $1.146");
  });
});

describe("filter and sort", () => {
  const a = row({ id: "acme-a", mpn: "A", ann: "2026-12-10", ws: "microcontroller", buy: [{ v: "X", p: 9, cur: "USD", q: 1, lt: 4, at: "2026-12-10", l: "f", s: 0 }] });
  const b = row({ id: "acme-b", mpn: "B", grp: "imu", ann: "2026-11-01", buy: [{ v: "X", p: 2, cur: "USD", q: 1, at: "2026-12-10", l: "f", s: 0 }] });
  const c = row({ id: "acme-c", mpn: "C", o: "base", seen: "2026-12-11", ws: "microcontroller" });

  it("filters by text, group and workstation category", () => {
    expect(filterRows([a, b, c], { grp: "imu" }).map((r) => r.id)).toEqual(["acme-b"]);
    expect(filterRows([a, b, c], { text: "acme b" }).map((r) => r.id)).toEqual([]);
    expect(filterRows([a, b, c], { text: " IMU " }).map((r) => r.id)).toEqual(["acme-b"]);
    expect(filterRows([a, b, c], { text: "48 mhz" }).length).toBe(3);
    expect(filterRows([a, b, c], { ws: "microcontroller" }).map((r) => r.id)).toEqual(["acme-a", "acme-c"]);
  });

  it("sorts with missing values last", () => {
    expect(sortRows([a, b, c], "newest").map((r) => r.id)).toEqual(["acme-a", "acme-b", "acme-c"]);
    expect(sortRows([a, b, c], "price").map((r) => r.id)).toEqual(["acme-b", "acme-a", "acme-c"]);
    expect(sortRows([a, b, c], "lead").map((r) => r.id)).toEqual(["acme-a", "acme-b", "acme-c"]);
  });

  it("lists only watch-found parts as newer for a category", () => {
    expect(newerInCategory([a, b, c], "microcontroller").map((r) => r.id)).toEqual(["acme-a"]);
  });
});

describe("Learn", () => {
  it("puts new unlearned cards first, then go-to parts, then reviews", () => {
    const rows = [row({ id: "p1", ann: "2026-11-01" }), row({ id: "p2", ann: "2026-12-01" }), row({ id: "p3", ann: "2026-12-05" }), row({ id: "b1", o: "base", seen: "2026-12-12" })];
    const progress = { ...EMPTY_PROGRESS, learned: { p3: "2026-12-06" } };
    expect(deckOrder(rows, progress).map((r) => r.id)).toEqual(["p2", "p1", "b1", "p3"]);
  });

  it("shuffles quiz options the same way every time and tracks the answer", () => {
    const items = [["Q?", "right", "wrong 1", "wrong 2"], ["Q2?", "yes", "no", "maybe"]] as const;
    const one = buildQuiz(items, "part#2026-12-12");
    expect(buildQuiz(items, "part#2026-12-12")).toEqual(one);
    one.forEach((q, i) => {
      expect([...q.options].sort()).toEqual([...items[i].slice(1)].sort());
      expect(q.options[q.answerIndex]).toBe(items[i][1]);
    });
    expect(buildQuiz(undefined, "x")).toEqual([]);
  });

  it("awards XP and builds a daily streak", () => {
    let p = completeCard(EMPTY_PROGRESS, "p1", 3, "2026-12-10", "A tiny tracker");
    expect(p).toMatchObject({ xp: 10 + 15 + 5, streak: 1, best: 1, lastDay: "2026-12-10" });
    p = completeCard(p, "p2", 1, "2026-12-10");
    expect(p.streak).toBe(1);
    p = completeCard(p, "p3", 0, "2026-12-11");
    expect(p.streak).toBe(2);
    expect(currentStreak(p, "2026-12-12")).toBe(2);
    expect(currentStreak(p, "2026-12-13")).toBe(0);
    p = completeCard(p, "p4", 0, "2026-12-14");
    expect(p).toMatchObject({ streak: 1, best: 2 });
  });

  it("gives no card XP for a review, only for right answers", () => {
    const p = completeCard(EMPTY_PROGRESS, "p1", 0, "2026-12-10");
    expect(completeCard(p, "p1", 2, "2026-12-10").xp).toBe(p.xp + 10);
    expect(completeCard(p, "p1", 2, "2026-12-10").learned.p1).toBe("2026-12-10");
  });

  it("starts fresh from bad saved progress", () => {
    expect(readProgress("junk")).toEqual(EMPTY_PROGRESS);
    expect(readProgress({ v: 2, xp: 50 })).toEqual(EMPTY_PROGRESS);
    expect(readProgress({ v: 1, xp: -4, streak: "3", learned: { a: "2026-12-01", b: 7 } })).toMatchObject({ xp: 0, streak: 0, learned: { a: "2026-12-01" } });
  });

  it("levels up every 100 XP", () => {
    expect(level(0)).toEqual({ level: 1, into: 0, need: 100 });
    expect(level(250)).toEqual({ level: 3, into: 50, need: 100 });
  });
});

describe("standard fields", () => {
  const base = (extra: Partial<PartRow> = {}) => row({
    o: "base",
    grp: "mosfet",
    id: "acme-x1",
    src: ["https://example.com/x1", "https://example.com/x1.pdf"],
    ds: 1,
    sp: [["pol", "N-Channel", "f", 0], ["vds", "30 V", "f", 0], ["id", "5.7A (Ta)", "f", 0], ["pkg", "SOT-23-3", "f", 0]],
    ...extra
  });

  it("labels standard keys and keeps free labels as written", () => {
    expect(fieldLabel("mosfet", "rds")).toBe("On-resistance (max)");
    expect(fieldLabel("mcu", "Core")).toBe("Core");
    expect(fieldLabel("mcu", "Wireless")).toBe("Wireless");
  });

  it("counts what's known, including datasheet, price at 1 and 100, and lead time", () => {
    const c = coverage(base({ buy: [{ v: "DigiKey", p: 0.52, cur: "USD", q: 1, br: [[100, 0.2043]], lt: 16, at: "2026-10-01", l: "f", s: 0 }] }));
    expect(c.total).toBe(standardFields("mosfet").length + 4);
    expect(c.missing).toEqual(["On-resistance (max)", "Gate threshold (max)", "Gate charge (max)", "Operating temperature"]);
    expect(coverage(base()).missing).toContain("Price at 100");
  });

  it("warns about unknown standard fields on go-to rows only", () => {
    const line = (r: PartRow) => JSON.stringify(r);
    const db = parsePartsDb([line(base()), line(row({ id: "acme-x2", mpn: "X2" }))].join("\n"));
    expect(db.errors).toEqual([]);
    expect(db.warnings.map((w) => w.id)).toEqual(["acme-x1"]);
    expect(db.warnings[0].message).toContain("rds");
  });

  it("checks datasheet index and price breaks", () => {
    expect(validateRow(base({ ds: 5 }))).toContain("ds must index src");
    const e = validateRow(base({ buy: [{ v: "DigiKey", p: 1, cur: "USD", q: 1, br: [[0, 1]], at: "2026-12-01", l: "f", s: 0 }] }));
    expect(e).toContain("buy[0].br must be [[quantity, price], ...]");
  });

  it("reads the price at a quantity from p/q or the breaks, lowest seller first", () => {
    const r = base({ buy: [
      { v: "DigiKey", p: 0.52, cur: "USD", q: 1, br: [[100, 0.2043]], at: "2026-12-01", l: "f", s: 0 },
      { v: "Mouser", p: 0.48, cur: "USD", q: 1, br: [[100, 0.25]], at: "2026-12-01", l: "f", s: 0 }
    ] });
    expect(priceAt(r, 1)?.offer.v).toBe("Mouser");
    expect(priceAt(r, 100)).toMatchObject({ price: 0.2043, atQty: 100 });
    expect(priceAt(r, 1000)).toMatchObject({ price: 0.2043, atQty: 100 });
    expect(priceAt(r, 50)).toMatchObject({ price: 0.48, atQty: 1 });
    const h7 = base({ buy: [{ v: "DigiKey", p: 18.9, cur: "USD", q: 1, br: [[90, 12.91378]], at: "2026-10-22", l: "f", s: 0 }] });
    expect(priceAt(h7, 100)).toMatchObject({ price: 12.91378, atQty: 90 });
    expect(priceAt(base({ buy: [{ v: "LCSC", p: 3, cur: "USD", at: "2026-12-01", l: "f", s: 0 }] }), 1)).toBeUndefined();
  });

  it("makes quiz questions only from recorded values, with wrong answers from peers", () => {
    const a = base();
    const b = base({ id: "acme-x2", mpn: "X2", sp: [["pol", "P-Channel", "f", 0], ["vds", "20 V", "f", 0], ["id", "4A", "f", 0], ["pkg", "SOT-23", "f", 0]] });
    const c = base({ id: "acme-x3", mpn: "X3", sp: [["pol", "N-Channel", "f", 0], ["vds", "60 V", "f", 0], ["id", "0.2A", "f", 0], ["pkg", "SC-70", "f", 0]] });
    const items = autoQuiz(a, [a, b, c]);
    expect(items.length).toBeGreaterThanOrEqual(2);
    for (const [q, ans, w1, w2] of items) {
      expect(a.sp.some((s) => s[1] === ans), q).toBe(true);
      expect([w1, w2].every((w) => w !== ans)).toBe(true);
    }
    // "Channel" has only one distinct wrong value among peers, so it is never asked.
    expect(items.some(([q]) => q.includes("channel"))).toBe(false);
    expect(autoQuiz(a, [a, b, c])).toEqual(items);
    expect(quizFor(a, [a])).toEqual([]);
  });
});
