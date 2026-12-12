import { ExternalLink } from "lucide-react";
import { STATUS_LABEL, freshness, formatPrice, latestOffers, type Lane, type PartRow } from "../../domain/partsdb";

export const LANE_LABEL: Record<Lane, string> = { f: "Maker", p: "Press", c: "Community" };
export const LANE_HELP: Record<Lane, string> = {
  f: "From the manufacturer's or seller's own page",
  p: "From a news or press write-up, not yet on the maker's page",
  c: "From a forum or community post, unverified"
};

export function LaneTag({ lane }: { lane: Lane }) {
  return <span className={`lane lane-${lane}`} title={LANE_HELP[lane]}>{LANE_LABEL[lane]}</span>;
}

export function StatusTag({ row }: { row: PartRow }) {
  const warn = row.st === "nrnd" || row.st === "eol" || row.st === "unknown";
  return <span className={warn ? "pdb-status warn" : "pdb-status"}>{STATUS_LABEL[row.st]}</span>;
}

export function originLabel(row: PartRow): string {
  return row.o === "watch" ? "New" : row.o === "base" ? "Go-to part" : "In a design";
}

/** All specs with where each value came from. */
export function SpecList({ row }: { row: PartRow }) {
  return (
    <dl className="pdb-specs">
      {row.sp.map(([label, value, lane, s], i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd>{value} <a href={row.src[s]} target="_blank" rel="noreferrer noopener" aria-label={`Source for ${label}`}><LaneTag lane={lane} /></a></dd>
        </div>
      ))}
    </dl>
  );
}

/** Latest snapshot per seller: price, stock, lead time and how old the reading is. */
export function OfferList({ row, today }: { row: PartRow; today: string }) {
  const offers = latestOffers(row);
  if (!offers.length) return <p className="micro-note">No price or lead time recorded yet: unknown, not free.</p>;
  return (
    <ul className="pdb-offers">
      {offers.map((o) => {
        const f = freshness(o, today);
        return (
          <li key={o.v}>
            <a href={row.src[o.s]} target="_blank" rel="noreferrer noopener"><strong>{o.v}</strong><ExternalLink size={12} /></a>
            <span className="pdb-price">{formatPrice(o)}</span>
            <span>{o.lt !== undefined ? `${o.lt} wk lead` : "lead unknown"}</span>
            <span>{o.stk !== undefined ? `${o.stk.toLocaleString("en-US")} in stock` : "stock unknown"}</span>
            <span className={f.stale ? "pdb-age stale" : "pdb-age"}>{f.label}{f.stale && !o.c ? ", recheck" : ""}</span>
            {o.sku && <small>{o.sku}</small>}
            {o.note && <small>{o.note}</small>}
          </li>
        );
      })}
    </ul>
  );
}
