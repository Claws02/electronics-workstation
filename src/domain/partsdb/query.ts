import { STALE_DAYS } from "./parse";
import type { PartGroup, PartOffer, PartRow, PartStatus } from "./types";

const DAY = 86_400_000;

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

/** Newest snapshot per seller, newest first. */
export function latestOffers(row: PartRow): PartOffer[] {
  const best = new Map<string, PartOffer>();
  for (const o of row.buy ?? []) {
    const cur = best.get(o.v);
    if (!cur || o.at > cur.at) best.set(o.v, o);
  }
  return [...best.values()].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : a.v.localeCompare(b.v)));
}

/** Older snapshots for one seller, newest first (the price / lead-time history). */
export function offerHistory(row: PartRow, seller: string): PartOffer[] {
  return (row.buy ?? []).filter((o) => o.v === seller).sort((a, b) => (a.at < b.at ? 1 : -1));
}

export interface Freshness {
  days: number;
  stale: boolean;
  /** Plain-language age, e.g. "read Dec 12" or "cached copy, age unknown". */
  label: string;
}

export function freshness(o: PartOffer, today: string): Freshness {
  const days = Math.max(0, daysBetween(o.at, today));
  if (o.c) return { days, stale: true, label: "cached copy, age unknown" };
  return { days, stale: days > STALE_DAYS, label: days === 0 ? "read today" : `${days} day${days === 1 ? "" : "s"} old` };
}

/** Lowest quantity-1 price across sellers' latest snapshots, per currency (no conversion). */
export function unitPrice(row: PartRow): PartOffer | undefined {
  const ones = latestOffers(row).filter((o) => o.p !== undefined && o.q === 1);
  return ones.sort((a, b) => (a.p as number) - (b.p as number))[0];
}

/** Shortest lead time quoted across sellers' latest snapshots. */
export function leadWeeks(row: PartRow): number | undefined {
  const lts = latestOffers(row).map((o) => o.lt).filter((v): v is number => v !== undefined);
  return lts.length ? Math.min(...lts) : undefined;
}

export function formatPrice(o: PartOffer): string {
  if (o.p === undefined) return "no price";
  const sym = o.cur === "USD" ? "$" : o.cur === "GBP" ? "£" : o.cur === "EUR" ? "€" : "";
  const amount = o.p.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(o.p) ? 0 : 2, maximumFractionDigits: o.p >= 100 ? 2 : 4 });
  const money = sym ? `${sym}${amount}` : `${amount} ${o.cur}`;
  return o.q === undefined ? `from ${money}` : o.q === 1 ? money : `${money} @ ${o.q.toLocaleString("en-US")}`;
}

export type SortKey = "newest" | "price" | "lead";

export interface DbFilter {
  text?: string;
  grp?: PartGroup;
  st?: PartStatus;
  ws?: string;
}

export function filterRows(rows: readonly PartRow[], f: DbFilter): PartRow[] {
  const q = f.text?.trim().toLowerCase();
  return rows.filter((r) =>
    (!f.grp || r.grp === f.grp) &&
    (!f.st || r.st === f.st) &&
    (!f.ws || r.ws === f.ws) &&
    (!q || [r.mpn, r.mfr, r.what, r.grp].join(" ").toLowerCase().includes(q)));
}

/**
 * "Newest" puts watch-found parts first (newest announcement first), then go-to and design parts.
 * Rows without the sort value go last; ties break on newest.
 */
export function sortRows(rows: readonly PartRow[], key: SortKey): PartRow[] {
  const day = (r: PartRow) => r.ann ?? r.seen;
  const rank = (r: PartRow) => (r.o === "watch" ? 0 : 1);
  const newest = (a: PartRow, b: PartRow) => rank(a) - rank(b) || (day(b) < day(a) ? -1 : day(b) > day(a) ? 1 : a.id.localeCompare(b.id));
  const by = (val: (r: PartRow) => number | undefined) => (a: PartRow, b: PartRow) => {
    const va = val(a), vb = val(b);
    if (va === undefined && vb === undefined) return newest(a, b);
    if (va === undefined) return 1;
    if (vb === undefined) return -1;
    return va - vb || newest(a, b);
  };
  const out = [...rows];
  if (key === "newest") return out.sort(newest);
  if (key === "price") return out.sort(by((r) => unitPrice(r)?.p));
  return out.sort(by(leadWeeks));
}

/** Watch-found parts in a workstation category, newest first: "what's new for this building block". */
export function newerInCategory(rows: readonly PartRow[], categoryId: string): PartRow[] {
  return sortRows(rows.filter((r) => r.ws === categoryId && r.o === "watch"), "newest");
}

export const GROUP_LABEL: Record<PartGroup, string> = {
  mcu: "Microcontrollers",
  rf: "RF & wireless",
  sensor: "Sensors",
  imu: "IMUs",
  power: "Power",
  "motor-driver": "Motor drivers",
  mosfet: "MOSFETs",
  "fpga-soc": "FPGAs & SoCs",
  compute: "Compute boards & modules",
  passive: "Passives",
  interconnect: "Connectors",
  other: "Other"
};

export const STATUS_LABEL: Record<PartStatus, string> = {
  announced: "Announced",
  sampling: "Sampling",
  orderable: "Orderable",
  crowdfunding: "Crowdfunding",
  nrnd: "Not for new designs",
  eol: "End of life",
  unknown: "Status unknown"
};
