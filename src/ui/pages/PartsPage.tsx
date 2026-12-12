import { useMemo, useState } from "react";
import { ArrowLeft, Check, FilePlus2, Pencil, Plus, RotateCcw, Search, Sparkles } from "lucide-react";
import { buildCatalog } from "../../data/catalog";
import { partsDb } from "../../data/partsDb";
import { newerInCategory } from "../../domain/partsdb";
import { activeRequirements } from "../../domain/design/selection";
import { isUserPart } from "../../domain/userParts";
import { getArchitecture } from "../../domain/design/architectures";
import { isShortlisted, toggleShortlist, touch } from "../../domain/design/projects";
import { rankCandidates } from "../../domain/evaluate";
import { schemaRegistry } from "../../domain/schema";
import { completeness } from "../../domain/specs";
import type { Requirement } from "../../domain/types";
import { DetailToggle, Notice, PageHeader, PartCard, SearchLinks, schemaOf } from "../components/common";
import { IntakeCard } from "../components/IntakeCard";
import { RequirementEditor, RequirementSummary } from "../components/RequirementEditor";
import type { Route } from "../route";
import type { SavedIntake } from "../state/persist";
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
  const edited = category ? store.state.categoryRequirements[category] : undefined;
  const active = schema ? activeRequirements(schema, { rail, edited }) : undefined;
  const requirements: Requirement[] = active?.requirements ?? [];
  const derived = active?.origin === "design" ? active.requirements : undefined;
  const [editorVersion, setEditorVersion] = useState(0);

  const catalog = buildCatalog(store.state.userParts).components;
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of catalog) m[c.categoryId] = (m[c.categoryId] ?? 0) + 1;
    return m;
  }, [catalog]);

  const inCategory = catalog.filter((c) => !category || c.categoryId === category);
  const q = query.trim().toLowerCase();
  const visible = inCategory.filter((c) => !q || [c.name, c.manufacturer, c.manufacturerPartNumber, schemaOf(c)?.label ?? "", ...c.tags].join(" ").toLowerCase().includes(q));
  const ranked = schema ? rankCandidates(visible, requirements, schema, (c) => completeness(c, schema), active?.extraChecks) : undefined;
  const addPart = () => navigate({ page: "partForm", category: category ?? "dc-dc-converter", projectId: route.projectId, subsystemId: route.subsystemId });

  function setCategory(id: string | undefined) {
    navigate({ page: "parts", category: id, projectId: route.projectId, subsystemId: route.subsystemId });
  }

  function setRequirements(next: Requirement[]) {
    if (!category) return;
    store.update((s) => ({ ...s, categoryRequirements: { ...s.categoryRequirements, [category]: next } }));
  }

  function resetRequirements() {
    if (!category) return;
    store.update((s) => {
      const next = { ...s.categoryRequirements };
      delete next[category];
      const intake = { ...s.intake };
      delete intake[category];
      return { ...s, categoryRequirements: next, intake };
    });
    setEditorVersion((n) => n + 1);
  }

  function applyIntake(saved: SavedIntake, next: Requirement[]) {
    if (!category) return;
    store.update((s) => ({ ...s, categoryRequirements: { ...s.categoryRequirements, [category]: next }, intake: { ...s.intake, [category]: saved } }));
    setEditorVersion((n) => n + 1);
  }

  const level = store.state.viewLevel;
  const setLevel = (viewLevel: typeof level) => store.update((s) => ({ ...s, viewLevel }));

  function toggleCompare(id: string) {
    store.update((s) => ({ ...s, compareIds: s.compareIds.includes(id) ? s.compareIds.filter((x) => x !== id) : [...s.compareIds, id] }));
  }

  function toggleProject(componentId: string) {
    if (!project || !subsystem) return;
    store.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === project.id ? touch(toggleShortlist(p, componentId, subsystem.id)) : p)) }));
  }

  const newer = category ? newerInCategory(partsDb.rows, category) : [];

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
        <button role="listitem" className={!category ? "tile active" : "tile"} onClick={() => setCategory(undefined)}>All parts<small>{catalog.length}</small></button>
        {schemaRegistry.categories().map((s) => (
          <button role="listitem" key={s.id} className={category === s.id ? "tile active" : "tile"} aria-pressed={category === s.id} onClick={() => setCategory(s.id)}>
            {s.label.split(" / ")[0].replace(/ \(.*\)$/, "")}<small>{counts[s.id] ?? 0}</small>
          </button>
        ))}
      </div>

      {schema && newer.length > 0 && (
        <div className="newer-banner">
          <Sparkles size={17} />
          <div>
            <strong>{newer.length} newer part{newer.length === 1 ? "" : "s"} in this category</strong>
            <span>Found by the weekly watch, latest {newer[0].mpn}. Worth a look before you lock a design.</span>
          </div>
          <button className="text-button" onClick={() => navigate({ page: "db", ws: category })}>See {newer.length === 1 ? "it" : "them"}</button>
        </div>
      )}

      {schema && (
        <details className="block-details what-matters">
          <summary>What matters when choosing: {schema.label.split(" / ")[0]}</summary>
          <dl className="param-help">
            {simpleParams.map((p) => <div key={p.key}><dt>{p.label}</dt><dd>{p.definition}</dd></div>)}
          </dl>
          <small>Full parameter dictionary: docs/schemas/{schema.id}@{schema.version}.md</small>
        </details>
      )}

      {schema && !derived && (
        <IntakeCard key={`${schema.id}-${editorVersion}`} schema={schema} saved={store.state.intake[schema.id]} onApply={applyIntake} />
      )}

      {schema && (
        <div className="requirements-card">
          <div className="section-head">
            <h2>Your requirements</h2>
            {!derived && edited && <button className="text-button" onClick={resetRequirements}><RotateCcw size={14} /> Reset</button>}
          </div>
          <div className="detail-row"><span>Detail</span><DetailToggle value={level} onChange={setLevel} /></div>
          {derived ? (
            <>
              <p className="micro-note">From your regulator sizing in “{project?.name}”. Change them on the project page.</p>
              <RequirementSummary schema={schema} requirements={derived} />
            </>
          ) : (
            <>
              <p className="micro-note">Type values with units, like “500 mA”, “3V3” or “4k7”. A plain number uses the field's unit.</p>
              <RequirementEditor key={`${schema.id}-${editorVersion}`} schema={schema} requirements={requirements} onChange={setRequirements} level={level} />
            </>
          )}
          <p className="micro-note">Missing data shows as unknown, never as a pass. Typical-only values and absolute-maximum ratings without margin show as warnings. Always confirm against the datasheet.</p>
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
            <PartCard key={component.id} component={component} evaluation={evaluation} level={level} actions={<>
              {project && subsystem && (
                <button className={inProject ? "select-button selected" : "primary-button"} aria-pressed={inProject} onClick={() => toggleProject(component.id)}>
                  {inProject ? <><Check size={14} /> Shortlisted</> : <><Plus size={14} /> Add to project</>}
                </button>
              )}
              <button className={inCompare ? "select-button selected" : "select-button"} aria-pressed={inCompare} onClick={() => toggleCompare(component.id)}>
                {inCompare ? <><Check size={14} /> In compare</> : "Compare"}
              </button>
              {isUserPart(component) && (
                <button className="text-button" onClick={() => navigate({ page: "partForm", id: component.id, category: component.categoryId, projectId: route.projectId, subsystemId: route.subsystemId })}><Pencil size={14} /> Edit</button>
              )}
            </>} />
          );
        })}
      </div>

      {cards.length === 0 && (
        <div className="empty-card">
          <h3>{inCategory.length === 0 ? "No catalog parts in this category yet" : "No parts match that search"}</h3>
          <p>{inCategory.length === 0 ? "Found one on a distributor site? Add it from its datasheet and it gets checked like the rest." : "Try a broader keyword."}</p>
        </div>
      )}

      {category && (
        <div className="add-part-card">
          <div>
            <strong>Have a datasheet?</strong>
            <span>Add a part with its key specs. It's checked against your requirements like the rest, and marked as entered by you.</span>
          </div>
          <button className="primary-button" onClick={addPart}><FilePlus2 size={15} /> Add a part from its datasheet</button>
        </div>
      )}

      {category && <SearchLinks query={subsystem?.searchTerm ?? CATEGORY_SEARCH[category] ?? schema!.label} title="Not finding it? Search distributors" />}
      <Notice>Parts marked <b>Datasheet · unverified</b> were transcribed from the manufacturer's datasheet (page noted on each value) but not yet reviewed. <b>Sample data</b> records are illustrative only. Parts you add are marked <b>Entered by you</b>. Always confirm against the datasheet; verified catalog ingestion comes in a later phase.</Notice>
    </section>
  );
}
