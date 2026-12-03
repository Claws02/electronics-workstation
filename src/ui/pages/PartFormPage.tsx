import { useMemo, useState } from "react";
import { ArrowLeft, Save, Trash2 } from "lucide-react";
import { schemaRegistry } from "../../domain/schema";
import { QUALIFIERS, type Qualifier } from "../../domain/schema/qualifiers";
import type { ParameterDefinition, QuantityParameter } from "../../domain/schema/types";
import { formatQuantity } from "../../domain/units/format";
import { parseQuantity } from "../../domain/units/parse";
import { buildUserPart, fieldLayout, formParameters, type UserPartInput, type UserSpec } from "../../domain/userParts";
import { newId } from "../../domain/design/projects";
import { Notice, PageHeader } from "../components/common";
import { UnitField } from "../components/UnitField";
import type { Route } from "../route";
import type { AppStore } from "../state/useAppState";

type Specs = Record<string, UserSpec[]>;

const QUAL_LABEL: Partial<Record<Qualifier, string>> = {
  rated: "Rated", nominal: "Nominal", max: "Max (guaranteed)", min: "Min (guaranteed)", typ: "Typical",
  rec_max: "Recommended max", rec_min: "Recommended min", abs_max: "Absolute max", abs_min: "Absolute min"
};

/** Canonical value + unit → text stored on the part (lossless enough to re-parse). */
const toText = (p: QuantityParameter, value: number | undefined, unit: string | undefined) =>
  value === undefined ? "" : formatQuantity(value, p.dimension, { unit, autoPrefix: false, digits: 12 });

function initialOf(p: QuantityParameter, text: string | undefined): { value?: number; unit?: string } {
  if (!text) return {};
  const r = parseQuantity(text, { dimension: p.dimension });
  return r.ok ? { value: r.value, unit: r.unit } : {};
}

function quantityText(specs: Specs, key: string, q: Qualifier): string | undefined {
  const s = specs[key]?.find((x) => "text" in x && x.qualifier === q);
  return s && "text" in s ? s.text : undefined;
}

function setQuantity(specs: Specs, key: string, q: Qualifier, text: string, replaceAll = false): Specs {
  const others = (specs[key] ?? []).filter((x) => !replaceAll && !("text" in x && x.qualifier === q));
  return { ...specs, [key]: text ? [...others, { text, qualifier: q }] : others };
}

function SpecField({ param, specs, onChange }: { param: ParameterDefinition; specs: Specs; onChange: (s: Specs) => void }) {
  const layout = fieldLayout(param);
  const storedQ = specs[param.key]?.find((x) => "text" in x);
  const [chosenQual, setChosenQual] = useState<Qualifier | undefined>(storedQ && "text" in storedQ ? storedQ.qualifier : undefined);
  const current = specs[param.key]?.[0];
  const value = current && "value" in current ? current.value : undefined;
  const label = <span className="field-label">{param.label}{param.symbol ? <small> {param.symbol}</small> : null}{param.requiredness === "required" ? <em> key spec</em> : null}</span>;

  if (layout.kind === "range" && param.dataType === "quantity") {
    const lo = initialOf(param, quantityText(specs, param.key, layout.low));
    const hi = initialOf(param, quantityText(specs, param.key, layout.high));
    return (
      <div className="form-field">
        {label}
        <small className="field-hint">{layout.label}</small>
        <div className="range-fields">
          <UnitField param={param} value={lo.value} unit={lo.unit ?? hi.unit} label={`${param.label}, lowest`} placeholder="from"
            onCommit={(v, u) => onChange(setQuantity(specs, param.key, layout.low, toText(param, v, u)))} />
          <span className="range-dash">to</span>
          <UnitField param={param} value={hi.value} unit={hi.unit ?? lo.unit} label={`${param.label}, highest`} placeholder="to"
            onCommit={(v, u) => onChange(setQuantity(specs, param.key, layout.high, toText(param, v, u)))} />
        </div>
      </div>
    );
  }
  if (layout.kind === "single" && param.dataType === "quantity") {
    const stored = storedQ;
    const qual = chosenQual ?? layout.qualifiers[0];
    const init = initialOf(param, stored && "text" in stored ? stored.text : undefined);
    return (
      <div className="form-field">
        {label}
        <div className="single-field">
          <UnitField param={param} value={init.value} unit={init.unit} label={param.label} placeholder="value"
            onCommit={(v, u) => onChange(setQuantity(specs, param.key, qual, toText(param, v, u), true))} />
          {layout.qualifiers.length > 1 ? (
            <select className="qual-select" aria-label={`${param.label}, which value`} value={qual} title={QUALIFIERS[qual].description}
              onChange={(e) => {
                const q = e.target.value as Qualifier;
                setChosenQual(q);
                const text = stored && "text" in stored ? stored.text : "";
                onChange({ ...specs, [param.key]: text ? [{ text, qualifier: q }] : [] });
              }}>
              {layout.qualifiers.map((q) => <option key={q} value={q}>{QUAL_LABEL[q] ?? q}</option>)}
            </select>
          ) : <small className="field-hint qual-fixed">{QUAL_LABEL[qual] ?? qual}</small>}
        </div>
      </div>
    );
  }
  if (layout.kind === "choice" && "options" in param) {
    return (
      <label className="form-field">
        {label}
        <select value={typeof value === "string" ? value : ""} onChange={(e) => onChange({ ...specs, [param.key]: e.target.value ? [{ value: e.target.value }] : [] })}>
          <option value="">— not stated —</option>
          {param.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
    );
  }
  if (layout.kind === "multi" && "options" in param) {
    const sel = Array.isArray(value) ? value : [];
    return (
      <div className="form-field">
        {label}
        <div className="choice-chips" role="group" aria-label={param.label}>
          {param.options.map((o) => {
            const on = sel.includes(o.value);
            return <button type="button" key={o.value} className={on ? "chip on" : "chip"} aria-pressed={on}
              onClick={() => { const next = on ? sel.filter((x) => x !== o.value) : [...sel, o.value]; onChange({ ...specs, [param.key]: next.length ? [{ value: next }] : [] }); }}>{o.label}</button>;
          })}
        </div>
      </div>
    );
  }
  if (layout.kind === "boolean") {
    return (
      <div className="form-field">
        {label}
        <div className="choice-chips" role="group" aria-label={param.label}>
          {([["Yes", true], ["No", false], ["Not stated", undefined]] as const).map(([t, b]) => (
            <button type="button" key={t} className={value === b ? "chip on" : "chip"} aria-pressed={value === b}
              onClick={() => onChange({ ...specs, [param.key]: b === undefined ? [] : [{ value: b }] })}>{t}</button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <label className="form-field">
      {label}
      <input type="text" value={typeof value === "string" ? value : ""} onChange={(e) => onChange({ ...specs, [param.key]: e.target.value ? [{ value: e.target.value }] : [] })} />
    </label>
  );
}

export default function PartFormPage({ store, navigate, route }: { store: AppStore; navigate: (r: Route) => void; route: Extract<Route, { page: "partForm" }> }) {
  const existing = route.id ? store.state.userParts.find((p) => p.id === route.id) : undefined;
  const now = new Date().toISOString();
  const [draft, setDraft] = useState<UserPartInput>(() => existing ?? {
    id: `user-${newId()}`, categoryId: route.category && schemaRegistry.latest(route.category) ? route.category : "dc-dc-converter",
    manufacturer: "", manufacturerPartNumber: "", datasheetUrl: "", package: "", specs: {}, createdAt: now, updatedAt: now
  });
  const [errors, setErrors] = useState<string[]>([]);
  const schema = schemaRegistry.latest(draft.categoryId)!;
  const params = useMemo(() => formParameters(schema), [schema]);
  const key = params.filter((p) => p.requiredness !== "optional");
  const more = params.filter((p) => p.requiredness === "optional");
  const back = () => navigate({ page: "parts", category: draft.categoryId, projectId: route.projectId, subsystemId: route.subsystemId });
  const set = (patch: Partial<UserPartInput>) => { setDraft((d) => ({ ...d, ...patch })); setErrors([]); };

  if (route.id && !existing) {
    return (
      <section className="page-section">
        <div className="empty-card"><h3>Part not found</h3><p>It may have been deleted, or it was saved on a different device.</p>
          <button className="primary-button" onClick={() => navigate({ page: "parts" })}>Find parts</button></div>
      </section>
    );
  }

  function save() {
    const input = { ...draft, updatedAt: new Date().toISOString() };
    const r = buildUserPart(input, schemaRegistry);
    if (!r.ok) {
      setErrors(r.errors);
      requestAnimationFrame(() => document.querySelector(".form-errors")?.scrollIntoView({ block: "center" }));
      return;
    }
    store.update((s) => ({ ...s, userParts: existing ? s.userParts.map((p) => (p.id === input.id ? input : p)) : [...s.userParts, input] }));
    back();
  }

  function remove() {
    if (!existing || !window.confirm(`Delete ${existing.manufacturerPartNumber}? This can't be undone.`)) return;
    store.update((s) => ({ ...s, userParts: s.userParts.filter((p) => p.id !== existing.id), compareIds: s.compareIds.filter((x) => x !== existing.id) }));
    back();
  }

  return (
    <section className="page-section part-form">
      <button className="back-link" onClick={back}><ArrowLeft size={15} /> Back to parts</button>
      <PageHeader eyebrow={existing ? "EDIT PART" : "ADD A PART"} title={existing ? existing.manufacturerPartNumber : <>From its <em>datasheet.</em></>}
        intro="Copy values from the datasheet's electrical characteristics table. Leave anything the datasheet doesn't state blank: blank stays unknown, never a pass." />

      <div className="form-card">
        <h2>The part</h2>
        {!existing && (
          <label className="form-field"><span className="field-label">Category</span>
            <select value={draft.categoryId} onChange={(e) => set({ categoryId: e.target.value, specs: {} })}>
              {schemaRegistry.categories().map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
        )}
        <label className="form-field"><span className="field-label">Manufacturer</span>
          <input type="text" autoComplete="off" value={draft.manufacturer} onChange={(e) => set({ manufacturer: e.target.value })} /></label>
        <label className="form-field"><span className="field-label">Part number</span>
          <input type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={draft.manufacturerPartNumber} onChange={(e) => set({ manufacturerPartNumber: e.target.value })} /></label>
        <label className="form-field"><span className="field-label">Datasheet link</span>
          <input type="url" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="https://…" value={draft.datasheetUrl} onChange={(e) => set({ datasheetUrl: e.target.value })} />
          <small className="field-hint">Required: it's the source for every value below.</small></label>
        <label className="form-field"><span className="field-label">Package</span>
          <input type="text" autoComplete="off" placeholder="e.g. SOT-23-6" value={draft.package ?? ""} onChange={(e) => set({ package: e.target.value })} /></label>
      </div>

      <div className="form-card" key={draft.categoryId}>
        <h2>Key specs</h2>
        <p className="micro-note">Prefer guaranteed min/max values. Typical values are accepted but checks treat them as warnings.</p>
        {key.map((p) => <SpecField key={p.key} param={p} specs={draft.specs} onChange={(specs) => set({ specs })} />)}
        {more.length > 0 && (
          <details className="block-details">
            <summary>More specs ({more.length})</summary>
            {more.map((p) => <SpecField key={p.key} param={p} specs={draft.specs} onChange={(specs) => set({ specs })} />)}
          </details>
        )}
      </div>

      {errors.length > 0 && (
        <div className="form-errors" role="alert">
          <Notice tone="warn"><strong>Fix these before saving:</strong><ul className="plain-list">{errors.map((e) => <li key={e}>{e}</li>)}</ul></Notice>
        </div>
      )}
      <div className="form-actions">
        <button className="primary-button" onClick={save}><Save size={15} /> {existing ? "Save changes" : "Save part"}</button>
        {existing && <button className="danger-button" onClick={remove}><Trash2 size={15} /> Delete</button>}
      </div>
      <Notice>Saved on this device only and marked <b>entered by you</b>. Values are checked for units and plausibility, not against the datasheet.</Notice>
    </section>
  );
}
