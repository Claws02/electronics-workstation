import { Fragment, useEffect, useMemo, useState } from "react";
import { ExternalLink, FileText, Search } from "lucide-react";
import {
  CLASS_LABEL, LCSC_CLASSES, LCSC_EXTRA_FIELDS, LCSC_GROUPS, filterLcsc, formatMoney, lcscDatasheetUrl, lcscFieldLabel, lcscPriceAt,
  lcscProductUrl, sortLcsc, standardFields, GROUP_LABEL, type LcscCatalog, type LcscClass, type LcscGroup, type LcscPart, type LcscSort
} from "../../domain/partsdb";
import type { Route } from "../route";
import { Notice } from "./common";

/**
 * The bulk LCSC tier: loads data/lcsc.jsonl on first open (its own chunk), then
 * shows one table per group with the standard fields. Rendering only; rules are
 * in domain/partsdb/lcsc.ts.
 */

const PAGE = 100;
const SORTS: Array<{ key: LcscSort; label: string }> = [
  { key: "class", label: "Basic first" },
  { key: "stock", label: "Most stock" },
  { key: "price", label: "Lowest price" }
];

type Load = { state: "loading" } | { state: "ready"; catalog: LcscCatalog } | { state: "failed" };

export function LcscCatalogView({ route, navigate }: { route: Extract<Route, { page: "db" }>; navigate: (r: Route) => void }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [query, setQuery] = useState("");
  const [classes, setClasses] = useState<LcscClass[]>([]);
  const [sort, setSort] = useState<LcscSort>("class");
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let live = true;
    import("../../data/lcscCatalog")
      .then((m) => { if (live) setLoad({ state: "ready", catalog: m.lcscCatalog }); })
      .catch(() => { if (live) setLoad({ state: "failed" }); });
    return () => { live = false; };
  }, []);

  const grp = (LCSC_GROUPS as readonly string[]).includes(route.grp ?? "") ? (route.grp as LcscGroup) : undefined;
  const parts = load.state === "ready" ? load.catalog.parts : [];
  const visible = useMemo(() => sortLcsc(filterLcsc(parts, { text: query, grp, cls: classes }), sort), [parts, query, grp, classes, sort]);
  useEffect(() => setShown(PAGE), [query, grp, classes, sort]);

  if (load.state === "loading") return <p className="micro-note" role="status">Loading the LCSC catalog…</p>;
  if (load.state === "failed") return <Notice tone="warn"><strong>The LCSC catalog didn't load.</strong><p>Check your connection and open this page again.</p></Notice>;

  const { catalog } = load;
  const h = catalog.header;
  const toggle = (c: LcscClass) => setClasses((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));

  return (
    <>
      <Notice>
        <strong>{parts.length.toLocaleString("en-US")} JLC assembly parts from LCSC</strong>
        <p>
          From the <a href={h?.from} target="_blank" rel="noopener noreferrer">jlcparts</a> catalog built {h?.created.slice(0, 10)}: every JLC <b>Basic</b> and <b>Preferred</b> part in these groups, plus <b>Extended</b> parts with at least {h?.minStock.toLocaleString("en-US")} in stock. Extended parts usually add a per-part setup fee at JLC assembly; check JLC's current terms.
          Values are LCSC's own parametric data, unverified: the catalog doesn't say whether a value is typical or maximum, and missing values show as <b>?</b>. Prices are {h?.cur} unit prices and stock is as of that date.
        </p>
      </Notice>

      {catalog.errors.length > 0 && (
        <Notice tone="warn"><strong>{catalog.errors.length} problem(s) in the LCSC file</strong><p>Those lines are hidden: {catalog.errors.slice(0, 3).map((e) => `line ${e.line}: ${e.message}`).join("; ")}</p></Notice>
      )}

      <div className="category-tiles" role="list">
        <button role="listitem" className={!grp ? "tile active" : "tile"} onClick={() => navigate({ page: "db", tier: "lcsc" })}>All<small>{parts.length}</small></button>
        {LCSC_GROUPS.map((g) => (
          <button role="listitem" key={g} className={grp === g ? "tile active" : "tile"} aria-pressed={grp === g} onClick={() => navigate({ page: "db", tier: "lcsc", grp: g })}>
            {GROUP_LABEL[g]}<small>{parts.filter((p) => p.grp === g).length}</small>
          </button>
        ))}
      </div>

      <div className="pdb-tools">
        <div className="searchbox">
          <Search size={18} />
          <input aria-label="Search the LCSC catalog" type="search" enterKeyHint="search" placeholder="Part number, LCSC code, maker, value…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <label className="pdb-sort">Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as LcscSort)}>
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        <div className="choice-chips lcsc-classes" role="group" aria-label="JLC class">
          {LCSC_CLASSES.map((c) => (
            <button key={c} type="button" className={classes.includes(c) ? "chip on" : "chip"} aria-pressed={classes.includes(c)} onClick={() => toggle(c)}>
              {CLASS_LABEL[c]} <small>{parts.filter((p) => p.cls === c && (!grp || p.grp === grp)).length}</small>
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0
        ? <div className="empty-card"><h3>No parts match</h3><p>Try a broader keyword, another group, or clear the class filter.</p></div>
        : <LcscTable parts={visible.slice(0, shown)} grp={grp} dsBase={h?.dsBase ?? ""} cur={h?.cur} />}

      {visible.length > shown && (
        <button className="text-button lcsc-more" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, visible.length - shown)} more of {visible.length - shown}</button>
      )}
    </>
  );
}

function LcscTable({ parts, grp, dsBase, cur }: { parts: readonly LcscPart[]; grp?: LcscGroup; dsBase: string; cur?: string }) {
  const fields = grp ? [...standardFields(grp).map((f) => f.k), ...Object.keys(LCSC_EXTRA_FIELDS).filter((k) => parts.some((p) => p.grp === grp && p.sp[k] !== undefined))] : ["pkg"];
  const money = (p: LcscPart, q: number) => { const x = lcscPriceAt(p, q); return x && (q === 1 || x.atQty > 1) ? formatMoney(x.price, cur) : undefined; };
  const cell = (v: string | undefined) => (v === undefined ? <td className="unknown">?</td> : <td>{v}</td>);
  return (
    <div className="pdb-table-wrap" tabIndex={0} aria-label={grp ? `LCSC ${GROUP_LABEL[grp]} table` : "LCSC catalog table"}>
      <table className="pdb-table lcsc-table">
        <thead>
          <tr>
            <th scope="col">Part</th>
            {!grp && <th scope="col">Group</th>}
            <th scope="col">Class</th><th scope="col">Stock</th><th scope="col">Price @1</th><th scope="col">@100</th>
            {fields.map((k) => <th scope="col" key={k}>{grp ? lcscFieldLabel(k, grp) : "Package"}</th>)}
          </tr>
        </thead>
        <tbody>
          {parts.map((p) => {
            const ds = lcscDatasheetUrl(p, { dsBase });
            return (
              <tr key={p.lcsc}>
                <th scope="row">
                  {p.mpn}
                  <small>{p.mfr}</small>
                  <span className="lcsc-links">
                    <a href={lcscProductUrl(p)} target="_blank" rel="noopener noreferrer">{p.lcsc} <ExternalLink size={11} aria-hidden="true" /></a>
                    {ds && <a href={ds} target="_blank" rel="noopener noreferrer" aria-label={`Datasheet for ${p.mpn}`}><FileText size={12} aria-hidden="true" /> PDF</a>}
                  </span>
                </th>
                {!grp && <td>{GROUP_LABEL[p.grp]}</td>}
                <td><span className={`lcsc-cls cls-${p.cls}`}>{CLASS_LABEL[p.cls]}</span></td>
                <td>{p.stk.toLocaleString("en-US")}</td>
                {cell(money(p, 1))}
                {cell(money(p, 100))}
                {fields.map((k) => <Fragment key={k}>{cell(p.sp[k])}</Fragment>)}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="micro-note">? = not in LCSC's catalog data. n/a = doesn't apply to this kind of part. Open the LCSC code for the live page.</p>
    </div>
  );
}
