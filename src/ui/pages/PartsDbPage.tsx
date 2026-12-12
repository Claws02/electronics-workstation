import { Fragment, useMemo, useState } from "react";
import { GraduationCap, Search, X } from "lucide-react";
import { partsDb } from "../../data/partsDb";
import { GROUP_LABEL, PART_GROUPS, STATUS_LABEL, coverage, fieldValue, filterRows, formatMoney, formatPrice, leadWeeks, latestOffers, priceAt, sortRows, standardFields, type PartGroup, type PartRow, type SortKey } from "../../domain/partsdb";
import { schemaRegistry } from "../../domain/schema";
import { Notice, PageHeader } from "../components/common";
import { LcscCatalogView } from "../components/LcscCatalogView";
import { OfferList, SpecList, StatusTag, originLabel } from "../components/PartBits";
import type { Route } from "../route";
import { localDay } from "../state/useLearnProgress";

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: "newest", label: "Newest" },
  { key: "price", label: "Lowest price" },
  { key: "lead", label: "Shortest lead" }
];

export default function PartsDbPage({ navigate, route }: { navigate: (r: Route) => void; route: Extract<Route, { page: "db" }> }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [view, setView] = useState<"cards" | "table">("cards");
  const today = localDay();
  const lcsc = route.tier === "lcsc";
  const rows = partsDb.rows;
  const grp = PART_GROUPS.includes(route.grp as PartGroup) ? (route.grp as PartGroup) : undefined;
  const wsLabel = route.ws ? schemaRegistry.latest(route.ws)?.label.split(" / ")[0] : undefined;

  const groups = useMemo(() => PART_GROUPS.filter((g) => rows.some((r) => r.grp === g)), [rows]);
  const visible = sortRows(filterRows(rows, { text: query, grp, ws: wsLabel ? route.ws : undefined }), sort);
  const newCount = rows.filter((r) => r.o === "watch").length;
  const kb = Math.max(1, Math.round(partsDb.bytes / 1024));

  return (
    <section className="page-section">
      <PageHeader eyebrow="PARTS DATABASE" title={<>What's <em>new</em> in parts</>}
        intro={lcsc
          ? "The bulk LCSC catalog: JLC assembly parts with LCSC's own parametric data, mapped to the same standard fields. It's a separate file that loads when you open this tab."
          : `${rows.length} parts: ${newCount} found by the weekly watch and ${rows.length - newCount} go-to parts to compare them with. Prices and lead times are dated snapshots, not live quotes. The whole file is ${kb} KB.`}>
        <button className="primary-button" onClick={() => navigate({ page: "learn" })}><GraduationCap size={15} /> Learn the new parts</button>
      </PageHeader>

      <div className="segmented pdb-tier" role="group" aria-label="Which parts">
        <button aria-pressed={!lcsc} className={!lcsc ? "active" : ""} onClick={() => navigate({ page: "db" })}>Tracked parts ({rows.length})</button>
        <button aria-pressed={lcsc} className={lcsc ? "active" : ""} onClick={() => navigate({ page: "db", tier: "lcsc" })}>LCSC catalog</button>
      </div>

      {lcsc ? <LcscCatalogView route={route} navigate={navigate} /> : <>

      {partsDb.errors.length > 0 && (
        <Notice tone="warn"><strong>{partsDb.errors.length} problem(s) in the parts file</strong><p>Rows with problems are hidden until fixed: {partsDb.errors.slice(0, 3).map((e) => `line ${e.line}: ${e.message}`).join("; ")}</p></Notice>
      )}

      {wsLabel && (
        <div className="context-banner">
          <span>Showing parts for <b>{wsLabel}</b></span>
          <button className="text-button" onClick={() => navigate({ page: "db", grp: route.grp })}><X size={14} /> Show all</button>
        </div>
      )}

      <div className="category-tiles" role="list">
        <button role="listitem" className={!grp ? "tile active" : "tile"} onClick={() => navigate({ page: "db", ws: route.ws })}>All<small>{rows.length}</small></button>
        {groups.map((g) => (
          <button role="listitem" key={g} className={grp === g ? "tile active" : "tile"} aria-pressed={grp === g} onClick={() => navigate({ page: "db", grp: g, ws: route.ws })}>
            {GROUP_LABEL[g]}<small>{rows.filter((r) => r.grp === g).length}</small>
          </button>
        ))}
      </div>

      <div className="pdb-tools">
        <div className="searchbox">
          <Search size={18} />
          <input aria-label="Search the parts database" type="search" enterKeyHint="search" placeholder="Part number, maker, keyword…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <label className="pdb-sort">Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        {grp && (
          <div className="segmented" role="group" aria-label="View">
            <button aria-pressed={view === "cards"} className={view === "cards" ? "active" : ""} onClick={() => setView("cards")}>Cards</button>
            <button aria-pressed={view === "table"} className={view === "table" ? "active" : ""} onClick={() => setView("table")}>Table</button>
          </div>
        )}
      </div>

      {grp && view === "table" ? <GroupTable rows={visible} grp={grp} /> : <div className="card-list">
        {visible.map((r) => {
          const one = priceAt(r, 1);
          const at100 = priceAt(r, 100);
          const hundred = at100 && at100.atQty > 1 ? at100 : undefined;
          const anyPrice = one ? undefined : latestOffers(r).find((o) => o.p !== undefined);
          const lead = leadWeeks(r);
          const cov = r.o === "watch" ? undefined : coverage(r);
          return (
            <article key={r.id} className="part-card pdb-card">
              <header>
                <div>
                  <h3>{r.mpn}</h3>
                  <p>{r.mfr} · {GROUP_LABEL[r.grp]}</p>
                </div>
                <span className={r.o === "watch" ? "pdb-origin new" : "pdb-origin"}>{originLabel(r)}</span>
              </header>
              <p className="pdb-what">{r.what}</p>
              <div className="pdb-facts">
                <StatusTag row={r} />
                {one
                  ? <span><b>{formatMoney(one.price, one.offer.cur)}</b> each{hundred ? ` · ${formatMoney(hundred.price, hundred.offer.cur)} @ 100` : ""} · {one.offer.v}</span>
                  : <span><b>{anyPrice ? formatPrice(anyPrice) : "price unknown"}</b>{anyPrice ? ` · ${anyPrice.v}` : ""}</span>}
                <span>{lead !== undefined ? `${lead} wk lead` : "lead unknown"}</span>
                {r.ann && <span>Announced {r.ann}</span>}
                {cov && <span className={cov.known === cov.total ? "pdb-cov full" : "pdb-cov"} title={cov.missing.length ? `Unknown: ${cov.missing.join(", ")}` : "Every standard field is known"}>{cov.known}/{cov.total} fields known</span>}
              </div>
              <details className="pdb-more">
                <summary>Specs, prices and ideas</summary>
                <SpecList row={r} />
                <h4>Where to buy</h4>
                <OfferList row={r} today={today} />
                <h4>Ideas <small>(suggestions, not tested)</small></h4>
                <ul className="plain-list">{r.use.map((u, i) => <li key={i}>{u}</li>)}</ul>
              </details>
            </article>
          );
        })}
      </div>}

      {visible.length === 0 && (
        <div className="empty-card"><h3>No parts match</h3><p>Try a broader keyword or another group.</p></div>
      )}

      <Notice>Each value is tagged with where it came from: <b>Maker</b> (the manufacturer's or seller's own page), <b>Press</b> (a news write-up) or <b>Community</b> (unverified). Tap a tag to open its source. A price marked <b>recheck</b> is over 30 days old; a <b>cached copy</b> came from a stored page of unknown age. Missing values show as unknown. Always confirm against the datasheet before you design a part in.</Notice>
      </>}
    </section>
  );
}

/** One row per part, one column per standard field: the group as a real table. Scrolls sideways on a phone. */
function GroupTable({ rows, grp }: { rows: readonly PartRow[]; grp: PartGroup }) {
  const fields = standardFields(grp);
  const money = (r: PartRow, q: number) => { const x = priceAt(r, q); return x && (q === 1 || x.atQty > 1) ? formatMoney(x.price, x.offer.cur) : undefined; };
  const cell = (v: string | undefined) => (v === undefined ? <td className="unknown">?</td> : <td>{v}</td>);
  return (
    <div className="pdb-table-wrap" tabIndex={0} aria-label={`${GROUP_LABEL[grp]} table`}>
      <table className="pdb-table">
        <thead>
          <tr>
            <th scope="col">Part</th><th scope="col">Status</th><th scope="col">Price @1</th><th scope="col">@100</th><th scope="col">Lead</th>
            {fields.map((f) => <th scope="col" key={f.k}>{f.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const lead = leadWeeks(r);
            return (
              <tr key={r.id}>
                <th scope="row">{r.mpn}<small>{r.mfr}</small></th>
                <td>{STATUS_LABEL[r.st]}</td>
                {cell(money(r, 1))}
                {cell(money(r, 100))}
                {cell(lead !== undefined ? `${lead} wk` : undefined)}
                {fields.map((f) => <Fragment key={f.k}>{cell(fieldValue(r, f.k))}</Fragment>)}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="micro-note">? = not found in the sources checked. Prices are dated snapshots; open a card for the date and seller.</p>
    </div>
  );
}
