import { ExternalLink } from "lucide-react";
import { STATUS_LABEL, fieldLabel, formatMoney, freshness, formatPrice, latestOffers, standardFields, type Lane, type PartRow, type PartSpec } from "../../domain/partsdb";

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

/**
 * The group's standard fields in a fixed order (a gap reads "Unknown", never a guess),
 * then any other specs the row has, each with where the value came from.
 */
export function SpecList({ row }: { row: PartRow }) {
  const std = row.o === "watch" ? [] : standardFields(row.grp);
  const stdKeys = new Set(std.map((f) => f.k));
  const extra = row.sp.filter((s) => !stdKeys.has(s[0]));
  const item = (key: string, label: string, spec: PartSpec | undefined) => (
    <div key={key} className={spec ? undefined : "unknown"}>
      <dt>{label}</dt>
      {spec
        ? <dd>{spec[1]} <a href={row.src[spec[3]]} target="_blank" rel="noreferrer noopener" aria-label={`Source for ${label}`}><LaneTag lane={spec[2]} /></a></dd>
        : <dd>Unknown</dd>}
    </div>
  );
  return (
    <dl className="pdb-specs">
      {std.map((f) => item(f.k, f.label, row.sp.find((s) => s[0] === f.k)))}
      {extra.map((s, i) => item(`x${i}`, fieldLabel(row.grp, s[0]), s))}
      {row.ds !== undefined && (
        <div><dt>Datasheet</dt><dd><a href={row.src[row.ds]} target="_blank" rel="noreferrer noopener">Open <ExternalLink size={12} /></a></dd></div>
      )}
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
            <span className="pdb-price">{formatPrice(o)}{(o.br ?? []).map((b) => <small key={b[0]}> · {formatMoney(b[1], o.cur)} @ {b[0].toLocaleString("en-US")}</small>)}</span>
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
