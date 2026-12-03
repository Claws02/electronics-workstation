import { useState } from "react";
import { Boxes, X } from "lucide-react";
import { buildCatalog } from "../../data/catalog";
import { buildComparison } from "../../domain/compare";
import { schemaRegistry } from "../../domain/schema";
import { CONFIDENCE_LABEL, Notice, PageHeader } from "../components/common";
import type { DataConfidence } from "../../domain/types";
import type { Route } from "../route";
import type { AppStore } from "../state/useAppState";

export default function ComparePage({ store, navigate }: { store: AppStore; navigate: (r: Route) => void }) {
  // Default: shared specs only for same-category parts; everything for mixed categories (they share little).
  const [sharedChoice, setSharedOnly] = useState<boolean | undefined>(undefined);
  const selected = buildCatalog(store.state.userParts).components.filter((c) => store.state.compareIds.includes(c.id));
  const allRows = buildComparison(selected, schemaRegistry);
  const mixed = new Set(selected.map((c) => c.categoryId)).size > 1;
  const sharedOnly = sharedChoice ?? !mixed;
  const rows = sharedOnly ? allRows.filter((r) => r.values.every((v) => v.text !== undefined)) : allRows;
  const remove = (id: string) => store.update((s) => ({ ...s, compareIds: s.compareIds.filter((x) => x !== id) }));

  return (
    <section className="page-section">
      <PageHeader eyebrow="COMPARE" title={<>Side by <em>side.</em></>} intro="Missing values stay visible instead of being silently left out." />
      {selected.length > 0 && (
        <div className="compare-chips">
          {selected.map((c) => (
            <span key={c.id} className="compare-chip">
              <b>{c.manufacturerPartNumber}</b>
              <button className="icon-button small" aria-label={`Remove ${c.manufacturerPartNumber} from comparison`} onClick={() => remove(c.id)}><X size={15} /></button>
            </span>
          ))}
          <button className="text-button" onClick={() => store.update((s) => ({ ...s, compareIds: [] }))}>Clear all</button>
        </div>
      )}
      {selected.length < 2 ? (
        <div className="empty-card">
          <Boxes size={28} />
          <h3>Pick at least two parts</h3>
          <p>Tap “Compare” on parts in Find parts.</p>
          <button className="primary-button" onClick={() => navigate({ page: "parts" })}>Find parts</button>
        </div>
      ) : (
        <>
          {mixed && <Notice tone="warn"><strong>These parts are from different categories.</strong> Only specs they share can be compared meaningfully.</Notice>}
          <label className="toggle">
            <input type="checkbox" checked={sharedOnly} onChange={(e) => setSharedOnly(e.target.checked)} />
            Only show specs every part has
            <small>({rows.length} of {allRows.length})</small>
          </label>
          {rows.length === 0 ? (
            <div className="empty-card"><h3>No specs in common</h3><p>Turn off the filter to see everything side by side.</p></div>
          ) : (
            <div className="comparison-table">
              <table>
                <thead><tr><th>SPEC</th>{selected.map((c) => (
                  <th key={c.id}>{c.manufacturerPartNumber}<small>{c.manufacturer}</small>
                    {c.datasheetUrl && <a className="th-source" href={c.datasheetUrl} target="_blank" rel="noreferrer">source</a>}
                  </th>
                ))}</tr></thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.key}>
                      <td>{row.label}</td>
                      {row.values.map((v) => (
                        <td key={v.componentId} data-label={selected.find((c) => c.id === v.componentId)?.manufacturerPartNumber}>
                          <strong>{v.text ?? "—"}</strong>
                          <small>{v.text === undefined ? "not on file" : CONFIDENCE_LABEL[v.confidence as DataConfidence] ?? v.confidence}</small>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      <Notice><strong>Comparison is not a compatibility check.</strong> Values may be measured under different conditions. Confirm in each datasheet.</Notice>
    </section>
  );
}
