import { useMemo, useState } from "react";
import { ArrowLeft, Check, Plus, RotateCcw, Search } from "lucide-react";
import { CATEGORY_TEMPLATES, categoryIdOf, legacyRequirementsFromDesign } from "../../data/legacyAdapter";
import { sampleComponents } from "../../data/sampleComponents";
import { getArchitecture } from "../../domain/design/architectures";
import { sizePowerRail } from "../../domain/design/powerRail";
import { isShortlisted, toggleShortlist, touch } from "../../domain/design/projects";
import { rankCandidates } from "../../domain/evaluate";
import { schemaRegistry } from "../../domain/schema";
import type { ComponentRequirement } from "../../domain/types";
import { Notice, PageHeader, PartCard, SearchLinks } from "../components/common";
import type { Route } from "../route";
import type { AppStore } from "../state/useAppState";

/** Distributor search phrase per category, used when the catalog has nothing (or not enough). */
const CATEGORY_SEARCH: Record<string, string> = {
  mosfet: "N-channel MOSFET",
  "dc-dc-converter": "buck converter",
  microcontroller: "microcontroller",
  imu: "6-axis IMU",
  capacitor: "ceramic capacitor",
  connector: "wire to board connector",
  motor: "brushless DC motor"
};

export default function PartsPage({ store, navigate, route }: { store: AppStore; navigate: (r: Route) => void; route: Extract<Route, { page: "parts" }> }) {
  const [query, setQuery] = useState("");
  const category = route.category && schemaRegistry.latest(route.category) ? route.category : undefined;
  const schema = category ? schemaRegistry.latest(category) : undefined;
  const project = route.projectId ? store.state.projects.find((p) => p.id === route.projectId) : undefined;
  const subsystem = project && route.subsystemId ? getArchitecture(project.architectureId)?.subsystems.find((s) => s.id === route.subsystemId) : undefined;

  // Requirements: the project's sized power rail wins, then the user's edits, then the template.
  const rail = project && subsystem && category === "dc-dc-converter" ? project.powerRails[subsystem.id] : undefined;
  const railResult = rail ? sizePowerRail(rail) : undefined;
  const derived = railResult?.ok ? legacyRequirementsFromDesign(railResult.requirements) : undefined;
  const edited = category ? store.state.categoryRequirements[category] : undefined;
  const requirements: ComponentRequirement[] = derived ?? edited ?? (category ? CATEGORY_TEMPLATES[category] ?? [] : []);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of sampleComponents) { const id = categoryIdOf(c); if (id) m[id] = (m[id] ?? 0) + 1; }
    return m;
  }, []);

  const inCategory = sampleComponents.filter((c) => !category || categoryIdOf(c) === category);
  const q = query.trim().toLowerCase();
  const visible = inCategory.filter((c) => !q || [c.name, c.manufacturer, c.manufacturerPartNumber, c.category, ...c.tags].join(" ").toLowerCase().includes(q));
  const ranked = category && requirements.length ? rankCandidates(visible, requirements) : undefined;

  function setCategory(id: string | undefined) {
    navigate({ page: "parts", category: id, projectId: route.projectId, subsystemId: route.subsystemId });
  }

  function editRequirement(index: number, patch: Partial<ComponentRequirement>) {
    if (!category) return;
    store.update((s) => ({ ...s, categoryRequirements: { ...s.categoryRequirements, [category]: requirements.map((r, i) => (i === index ? { ...r, ...patch } : r)) } }));
  }

  function resetRequirements() {
    if (!category) return;
    store.update((s) => {
      const next = { ...s.categoryRequirements };
      delete next[category];
      return { ...s, categoryRequirements: next };
    });
  }

  function toggleCompare(id: string) {
    store.update((s) => ({ ...s, compareIds: s.compareIds.includes(id) ? s.compareIds.filter((x) => x !== id) : [...s.compareIds, id] }));
  }

  function toggleProject(componentId: string) {
    if (!project || !subsystem) return;
    store.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === project.id ? touch(toggleShortlist(p, componentId, subsystem.id)) : p)) }));
  }

  const simpleParams = schema?.parameters.filter((p) => p.level === "simple") ?? [];
  const cards = ranked ? ranked.map((r) => ({ component: r.component, evaluation: r })) : visible.map((c) => ({ component: c, evaluation: undefined }));

  return (
    <section className="page-section">
      {project && subsystem ? (
        <div className="context-banner">
          <button className="back-link" onClick={() => navigate({ page: "project", id: project.id })}><ArrowLeft size={15} /> {project.name}</button>
          <span>Choosing: <b>{subsystem.name}</b></span>
        </div>
      ) : null}
      <PageHeader eyebrow="FIND PARTS" title={schema ? schema.label : <>What part do you <em>need?</em></>}
        intro={schema ? schema.description : "Pick a category. Parts are only checked against requirements that apply to them."} />

      <div className="category-tiles" role="list">
        <button role="listitem" className={!category ? "tile active" : "tile"} onClick={() => setCategory(undefined)}>All parts<small>{sampleComponents.length}</small></button>
        {schemaRegistry.categories().map((s) => (
          <button role="listitem" key={s.id} className={category === s.id ? "tile active" : "tile"} aria-pressed={category === s.id} onClick={() => setCategory(s.id)}>
            {s.label.split(" / ")[0].replace(/ \(.*\)$/, "")}<small>{counts[s.id] ?? 0}</small>
          </button>
        ))}
      </div>

      {schema && (
        <details className="block-details what-matters">
          <summary>What matters when choosing: {schema.label.split(" / ")[0]}</summary>
          <dl className="param-help">
            {simpleParams.map((p) => <div key={p.key}><dt>{p.label}</dt><dd>{p.definition}</dd></div>)}
          </dl>
          <small>Full parameter dictionary: docs/schemas/{schema.id}@{schema.version}.md</small>
        </details>
      )}

      {category && requirements.length > 0 && (
        <div className="requirements-card">
          <div className="section-head">
            <h2>Your requirements</h2>
            {!derived && edited && <button className="text-button" onClick={resetRequirements}><RotateCcw size={14} /> Reset</button>}
          </div>
          {derived ? (
            <>
              <p className="micro-note">From your regulator sizing in “{project?.name}”. Change them on the project page.</p>
              <ul className="derived">
                {requirements.map((r) => (
                  <li key={r.key}>
                    <div className="derived-head"><span>{r.label}</span><b>{r.operator === "lte" ? "≤ " : r.operator === "gte" ? "≥ " : ""}{r.operator === "range" ? (r.min === r.max ? String(r.min) : `${r.min}–${r.max}`) : String(r.value)} {r.unit}</b></div>
                    <small>{r.explanation}</small>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            requirements.map((r, i) => (
              <div className="requirement-row" key={r.key}>
                <div>
                  <strong>{r.label} <span className="op">{r.operator === "gte" ? "at least" : r.operator === "lte" ? "at most" : ""}</span></strong>
                  <small>{r.explanation}</small>
                </div>
                <div className="unit-input">
                  <input type="number" inputMode="decimal" aria-label={`${r.label} (${r.unit})`} value={Number(r.value ?? 0)} onChange={(e) => editRequirement(i, { value: Number(e.target.value) })} />
                  <span>{r.unit}</span>
                </div>
                <label className="check-label"><input type="checkbox" checked={r.required} onChange={(e) => editRequirement(i, { required: e.target.checked })} /> Must have</label>
              </div>
            ))
          )}
          <p className="micro-note">Starter checks only. Missing data shows as unknown, never as a pass. Always confirm against the datasheet.</p>
        </div>
      )}

      <div className="searchbox">
        <Search size={18} />
        <input aria-label="Search parts" type="search" enterKeyHint="search" placeholder="Search part number, maker, keyword…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {!category && <p className="micro-note hint">Tip: pick a category to check parts against your requirements.</p>}

      <div className="card-list">
        {cards.map(({ component, evaluation }) => {
          const inCompare = store.state.compareIds.includes(component.id);
          const inProject = project && subsystem ? isShortlisted(project, component.id, subsystem.id) : false;
          return (
            <PartCard key={component.id} component={component} evaluation={evaluation} actions={<>
              {project && subsystem && (
                <button className={inProject ? "select-button selected" : "primary-button"} aria-pressed={inProject} onClick={() => toggleProject(component.id)}>
                  {inProject ? <><Check size={14} /> Shortlisted</> : <><Plus size={14} /> Add to project</>}
                </button>
              )}
              <button className={inCompare ? "select-button selected" : "select-button"} aria-pressed={inCompare} onClick={() => toggleCompare(component.id)}>
                {inCompare ? <><Check size={14} /> In compare</> : "Compare"}
              </button>
            </>} />
          );
        })}
      </div>

      {cards.length === 0 && (
        <div className="empty-card">
          <h3>{inCategory.length === 0 ? "No catalog parts in this category yet" : "No parts match that search"}</h3>
          <p>{inCategory.length === 0 ? "The verified catalog comes later. Use the distributor search below for now." : "Try a broader keyword."}</p>
        </div>
      )}

      {category && <SearchLinks query={subsystem?.searchTerm ?? CATEGORY_SEARCH[category] ?? schema!.label} title="Not finding it? Search distributors" />}
      <Notice>The catalog is a small set of <b>unverified sample records</b> used to demonstrate the workflow. Verified catalog ingestion is planned for a later phase.</Notice>
    </section>
  );
}
