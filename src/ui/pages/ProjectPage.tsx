import { useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, BookOpen, Calculator, CheckCircle2, Search, Trash2, X } from "lucide-react";
import { buildCatalog } from "../../data/catalog";
import { getArchitecture, REFERENCE_ARCHITECTURES, type Subsystem } from "../../domain/design/architectures";
import { matchIdea } from "../../domain/design/matchIdea";
import { CHEMISTRIES, inputChecklist, sizePowerRail, type BatteryChemistry, type PowerRailInputs, type PowerSource } from "../../domain/design/powerRail";
import { clearDecision, decisionDrift, makeDecision, setDecision } from "../../domain/design/decisions";
import { newId, shortlistFor, toggleShortlist, touch, type Project } from "../../domain/design/projects";
import { activeRequirements } from "../../domain/design/selection";
import { evaluateCandidate } from "../../domain/evaluate";
import { schemaRegistry } from "../../domain/schema";
import type { ComponentRecord, Requirement } from "../../domain/types";
import { Notice, SearchLinks, StatusPill } from "../components/common";
import JobCardPanel from "../components/JobCardPanel";
import type { Route } from "../route";
import type { AppStore } from "../state/useAppState";

export default function ProjectPage({ store, navigate, id }: { store: AppStore; navigate: (r: Route) => void; id: string }) {
  const project = store.state.projects.find((p) => p.id === id);
  if (!project) {
    return (
      <section className="page-section">
        <div className="empty-card">
          <h3>Project not found</h3>
          <p>It may have been deleted, or it was saved on a different device.</p>
          <button className="primary-button" onClick={() => navigate({ page: "projects" })}>Back to projects</button>
        </div>
      </section>
    );
  }

  const save = (fn: (p: Project) => Project) =>
    store.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === id ? touch(fn(p)) : p)) }));
  const arch = getArchitecture(project.architectureId);
  const catalog = buildCatalog(store.state.userParts).components;
  const covered = arch ? arch.subsystems.filter((s) => shortlistFor(project, s.id).length > 0).length : 0;
  const chosen = arch ? arch.subsystems.filter((s) => project.decisions[s.id]).length : 0;

  function remove() {
    if (window.confirm(`Delete “${project!.name}”? This can't be undone.`)) {
      store.update((s) => ({ ...s, projects: s.projects.filter((p) => p.id !== id) }));
      navigate({ page: "projects" });
    }
  }

  return (
    <section className="page-section">
      <button className="back-link" onClick={() => navigate({ page: "projects" })}><ArrowLeft size={15} /> Projects</button>
      <label className="visually-hidden" htmlFor="project-name">Project name</label>
      <input id="project-name" className="title-input" value={project.name} onChange={(e) => save((p) => ({ ...p, name: e.target.value }))} />
      <label className="field-label" htmlFor="project-idea">THE IDEA</label>
      <textarea id="project-idea" className="usecase-input" rows={2} value={project.idea} onChange={(e) => save((p) => ({ ...p, idea: e.target.value }))} />

      <button className="text-button job-jump" onClick={() => document.getElementById("job-card-title")?.scrollIntoView({ block: "start" })}>
        <ArrowDown size={15} /> Job card{project.job?.results ? `: ${project.job.results.verdict.toLowerCase().replace("cad", "CAD")}` : ""}
      </button>

      <ArchitecturePicker project={project} onPick={(architectureId) => save((p) => ({ ...p, architectureId }))} />

      {arch && (
        <>
          <div className="arch-summary">
            <div>
              <div className="eyebrow">REFERENCE DESIGN</div>
              <h2>{arch.name}</h2>
              <p>{arch.summary}</p>
            </div>
            <button className="text-button" onClick={() => navigate({ page: "reference", id: arch.id })}><BookOpen size={15} /> How others build this</button>
          </div>
          {arch.safetyNotes.length > 0 && (
            <Notice tone="warn">
              <strong>Safety</strong>
              <ul className="plain-list">{arch.safetyNotes.map((n) => <li key={n}>{n}</li>)}</ul>
            </Notice>
          )}
          <div className="progress">
            <div className="progress-track"><span style={{ width: `${(covered / arch.subsystems.length) * 100}%` }} /></div>
            <small>{covered} of {arch.subsystems.length} building blocks have a shortlisted part · {chosen} chosen</small>
          </div>
          <div className="block-list">
            {arch.subsystems.map((sub) => (
              <SubsystemCard key={sub.id} project={project} subsystem={sub} save={save} navigate={navigate} catalog={catalog}
                edited={sub.categoryId ? store.state.categoryRequirements[sub.categoryId] : undefined} />
            ))}
          </div>
        </>
      )}

      <JobCardPanel store={store} project={project} navigate={navigate} />

      <button className="danger-button" onClick={remove}><Trash2 size={15} /> Delete project</button>
    </section>
  );
}

function ArchitecturePicker({ project, onPick }: { project: Project; onPick: (id: string | undefined) => void }) {
  const [changing, setChanging] = useState(false);
  const matches = useMemo(() => matchIdea(project.idea), [project.idea]);
  if (project.architectureId && !changing) {
    return <button className="text-button change-arch" onClick={() => setChanging(true)}>Change reference design</button>;
  }
  return (
    <div className="arch-picker">
      <strong>Pick a reference design to lay out the building blocks</strong>
      {matches.length > 0 && <p>Best match for your idea: <b>{matches[0].architecture.name}</b></p>}
      <label className="visually-hidden" htmlFor="arch-select">Reference design</label>
      <select
        id="arch-select"
        value={project.architectureId ?? ""}
        onChange={(e) => {
          onPick(e.target.value || undefined);
          setChanging(false);
        }}
      >
        <option value="">Choose…</option>
        {REFERENCE_ARCHITECTURES.map((a) => (
          <option key={a.id} value={a.id}>{a.name}{matches[0]?.architecture.id === a.id ? " (best match)" : ""}</option>
        ))}
      </select>
      {project.architectureId && <button className="text-button" onClick={() => setChanging(false)}>Cancel</button>}
    </div>
  );
}

function SubsystemCard({ project, subsystem: sub, save, navigate, catalog, edited }: {
  catalog: ComponentRecord[];
  edited?: Requirement[];
  project: Project;
  subsystem: Subsystem;
  save: (fn: (p: Project) => Project) => void;
  navigate: (r: Route) => void;
}) {
  const shortlisted = shortlistFor(project, sub.id).map((cid) => catalog.find((c) => c.id === cid)).filter((c) => c !== undefined);
  const categoryLabel = sub.categoryId ? schemaRegistry.latest(sub.categoryId)?.label.split(" / ")[0] : undefined;
  const rail = project.powerRails[sub.id];
  // Open the sizing panel only if nothing was saved when the page loaded; never snap it shut after saving.
  const [sizingOpenAtStart] = useState(!rail);
  const [choosing, setChoosing] = useState<string | undefined>();
  const [note, setNote] = useState("");
  const schema = sub.categoryId ? schemaRegistry.latest(sub.categoryId) : undefined;
  const active = schema ? activeRequirements(schema, { rail, edited }) : undefined;
  const decision = project.decisions[sub.id];
  const chosenPart = decision ? catalog.find((c) => c.id === decision.componentId) : undefined;
  const current = decision && schema && active && chosenPart ? evaluateCandidate(chosenPart, active.requirements, schema, undefined, active.extraChecks) : undefined;
  return (
    <article className={decision ? "block-card done chosen" : shortlisted.length ? "block-card done" : "block-card"}>
      <header>
        <h3>{sub.name}</h3>
        <span className={categoryLabel ? "category-chip" : "category-chip none"}>{categoryLabel ?? "Not in catalog yet"}</span>
      </header>
      <p className="block-role">{sub.role}</p>

      {decision && !choosing && (
        <DecisionView decision={decision} current={current}
          onChange={() => setChoosing(decision.componentId)}
          onClear={() => { if (window.confirm(`Clear the choice of ${decision.componentLabel}? The part stays on the shortlist.`)) save((p) => clearDecision(p, sub.id)); }} />
      )}

      {shortlisted.length > 0 && (
        <ul className="shortlist">
          {shortlisted.map((c) => (
            <li key={c.id} className={decision?.componentId === c.id ? "chosen" : undefined}>
              <span><b>{c.manufacturerPartNumber}</b> {c.manufacturer}</span>
              <span className="shortlist-actions">
                {schema && decision?.componentId !== c.id && (
                  <button className="text-button small" onClick={() => { setChoosing(c.id); setNote(decision?.note ?? ""); }} aria-label={`Choose ${c.manufacturerPartNumber} for ${sub.name}`}>Choose</button>
                )}
                <button className="icon-button small" aria-label={`Remove ${c.manufacturerPartNumber} from shortlist`} onClick={() => save((p) => toggleShortlist(p, c.id, sub.id))}><X size={15} /></button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {choosing && schema && (() => {
        const c = shortlisted.find((x) => x.id === choosing);
        if (!c) return null;
        const preview = evaluateCandidate(c, active!.requirements, schema, undefined, active!.extraChecks);
        return (
          <div className="choose-form">
            <div className="choose-head"><span>Choose <b>{c.manufacturerPartNumber}</b> for {sub.name}</span><StatusPill status={preview.status} /></div>
            <small className="muted">Saves today's requirements ({active!.origin === "design" ? "from your sizing" : active!.origin === "edited" ? "your edited set" : "the default set"}) and this verdict with the choice, so you can see later why it was made.</small>
            <label className="field-label" htmlFor={`choose-note-${sub.id}`}>Why this part? (optional)</label>
            <textarea id={`choose-note-${sub.id}`} className="usecase-input" rows={2} placeholder="e.g. in stock, wide input, already used on another board" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="form-actions">
              <button className="primary-button" onClick={() => {
                const d = makeDecision({ id: newId(), subsystemId: sub.id, component: c, requirements: active!.requirements, schema, extraChecks: active!.extraChecks, note });
                save((p) => setDecision(p, d));
                setChoosing(undefined);
                setNote("");
              }}><CheckCircle2 size={15} /> Save choice</button>
              <button className="link-button" onClick={() => setChoosing(undefined)}>Cancel</button>
            </div>
          </div>
        );
      })()}

      <div className="block-actions">
        {sub.categoryId ? (
          <button className="primary-button" onClick={() => navigate({ page: "parts", category: sub.categoryId, projectId: project.id, subsystemId: sub.id })}>
            <Search size={15} /> {rail ? "Find parts for your rail" : "Find parts"}
          </button>
        ) : null}
      </div>

      {sub.sizedByPowerRailWizard && (
        <details className="block-details" open={sizingOpenAtStart}>
          <summary><Calculator size={15} /> {rail ? "Regulator sizing (saved)" : "Size this regulator"}</summary>
          <PowerRailWizard initial={rail} onSave={(inputs) => save((p) => ({ ...p, powerRails: { ...p.powerRails, [sub.id]: inputs } }))} />
        </details>
      )}
      <details className="block-details">
        <summary>What decides this choice</summary>
        <ul className="plain-list">{sub.decisions.map((d) => <li key={d}>{d}</li>)}</ul>
        {sub.approaches && (
          <div className="approaches">
            {sub.approaches.map((a) => <p key={a.name}><b>{a.name}:</b> {a.whenToUse}</p>)}
          </div>
        )}
      </details>
      <details className="block-details">
        <summary>{sub.categoryId ? "Search distributors" : "Find this part"}</summary>
        <SearchLinks query={sub.searchTerm} title="" />
      </details>
      <details className="block-details" open={Boolean(project.notes[sub.id])}>
        <summary>Notes</summary>
        <label className="visually-hidden" htmlFor={`notes-${sub.id}`}>Notes for {sub.name}</label>
        <textarea id={`notes-${sub.id}`} className="usecase-input" rows={2} placeholder="Ideas, constraints, links…" value={project.notes[sub.id] ?? ""}
          onChange={(e) => save((p) => ({ ...p, notes: { ...p.notes, [sub.id]: e.target.value } }))} />
      </details>
    </article>
  );
}

function DecisionView({ decision, current, onChange, onClear }: {
  decision: Project["decisions"][string];
  current: ReturnType<typeof evaluateCandidate> | undefined;
  onChange: () => void;
  onClear: () => void;
}) {
  const drift = decisionDrift(decision, current);
  return (
    <div className="decision">
      <div className="decision-head">
        <CheckCircle2 size={16} />
        <span>Chosen: <b>{decision.componentLabel}</b></span>
      </div>
      <div className="decision-meta">
        <span>Verdict when chosen:</span> <StatusPill status={decision.verdict} />
        <span>· {new Date(decision.decidedAt).toLocaleDateString()}</span>
      </div>
      {decision.note && <p className="decision-note">“{decision.note}”</p>}
      {drift.changed && (
        <Notice tone="warn">
          <strong>Things have changed since this choice</strong>
          <ul className="plain-list">{drift.changes.map((c) => <li key={c}>{c}</li>)}</ul>
          <p>Review the part again, then choose it again to record today's check, or pick another.</p>
        </Notice>
      )}
      <details className="decision-why">
        <summary>Requirements and checks saved with this choice ({decision.checks.length})</summary>
        <ul className="plain-list">{decision.checks.map((c) => <li key={c.paramKey}><b>{c.label}:</b> {c.status.replace("_", " ")} · {c.explanation}</li>)}</ul>
      </details>
      <div className="form-actions">
        {current && drift.changed && <button className="text-button small" onClick={onChange}>Re-check and choose again</button>}
        <button className="link-button" onClick={onClear}>Clear choice</button>
      </div>
    </div>
  );
}

type SourceKind = PowerSource["kind"];

const DEFAULT_INPUTS: PowerRailInputs = { source: { kind: "battery", chemistry: "li_ion", cells: 3 }, railVolts: 5, loadAmps: 1 };

function num(v: string): number {
  return v.trim() === "" ? Number.NaN : Number(v);
}

const MOUNTING_LABEL: Record<string, string> = { smd: "Surface mount", through_hole: "Through-hole", module: "Module" };

export function PowerRailWizard({ initial, onSave }: { initial?: PowerRailInputs; onSave: (i: PowerRailInputs) => void }) {
  const start = initial ?? DEFAULT_INPUTS;
  const [kind, setKind] = useState<SourceKind>(start.source.kind);
  const [chemistry, setChemistry] = useState<BatteryChemistry>(start.source.kind === "battery" ? start.source.chemistry : "li_ion");
  const [cells, setCells] = useState(String(start.source.kind === "battery" ? start.source.cells : 3));
  const [pdVolts, setPdVolts] = useState<9 | 15 | 20>(start.source.kind === "usb_pd" ? start.source.volts : 20);
  const [dcVolts, setDcVolts] = useState(String(start.source.kind === "dc_supply" ? start.source.volts : 12));
  const [dcTol, setDcTol] = useState(String(start.source.kind === "dc_supply" ? start.source.tolerancePct : 10));
  const [rail, setRail] = useState(String(start.railVolts));
  const [load, setLoad] = useState(String(start.loadAmps));
  const [peak, setPeak] = useState(start.peakAmps !== undefined ? String(start.peakAmps) : "");
  const [margin, setMargin] = useState(String(start.marginPct ?? 25));
  const [eff, setEff] = useState(start.efficiencyTargetPct !== undefined ? String(start.efficiencyTargetPct) : "");
  const [ambient, setAmbient] = useState(start.ambientC !== undefined ? String(start.ambientC) : "");
  const [heat, setHeat] = useState(start.maxHeatWatts !== undefined ? String(start.maxHeatWatts) : "");
  const [mounting, setMounting] = useState<PowerRailInputs["mounting"] | "">(start.mounting ?? "");
  const [saved, setSaved] = useState(false);

  const source: PowerSource =
    kind === "battery" ? { kind, chemistry, cells: num(cells) }
      : kind === "usb" ? { kind }
        : kind === "usb_pd" ? { kind, volts: pdVolts }
          : { kind, volts: num(dcVolts), tolerancePct: num(dcTol) };
  const opt = (t: string) => (t.trim() ? num(t) : undefined);
  const inputs: PowerRailInputs = {
    source, railVolts: num(rail), loadAmps: num(load), peakAmps: opt(peak), marginPct: num(margin),
    efficiencyTargetPct: opt(eff), ambientC: opt(ambient), maxHeatWatts: opt(heat), mounting: mounting || undefined
  };
  const checklist = inputChecklist(inputs);
  const result = sizePowerRail(inputs);
  const change = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setSaved(false); };

  return (
    <div className="wizard">
      <div className="wizard-grid">
        <label>Power source
          <select value={kind} onChange={(e) => change(setKind)(e.target.value as SourceKind)}>
            <option value="battery">Battery</option>
            <option value="usb">USB 5 V</option>
            <option value="usb_pd">USB-C Power Delivery</option>
            <option value="dc_supply">DC power supply / adapter</option>
          </select>
        </label>
        {kind === "battery" && <>
          <label>Chemistry
            <select value={chemistry} onChange={(e) => change(setChemistry)(e.target.value as BatteryChemistry)}>
              {Object.entries(CHEMISTRIES).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
            </select>
          </label>
          <label>Cells in series
            <input type="number" inputMode="numeric" min={1} max={24} value={cells} onChange={(e) => change(setCells)(e.target.value)} />
          </label>
        </>}
        {kind === "usb_pd" && (
          <label>PD voltage
            <select value={pdVolts} onChange={(e) => change(setPdVolts)(Number(e.target.value) as 9 | 15 | 20)}>
              <option value={9}>9 V</option><option value={15}>15 V</option><option value={20}>20 V</option>
            </select>
          </label>
        )}
        {kind === "dc_supply" && <>
          <label>Supply voltage (V)<input type="number" inputMode="decimal" value={dcVolts} onChange={(e) => change(setDcVolts)(e.target.value)} /></label>
          <label>Tolerance (±%)<input type="number" inputMode="decimal" value={dcTol} onChange={(e) => change(setDcTol)(e.target.value)} /></label>
        </>}
        <label>Rail voltage you need (V)<input type="number" inputMode="decimal" value={rail} onChange={(e) => change(setRail)(e.target.value)} /></label>
        <label>Continuous load (A)<input type="number" inputMode="decimal" value={load} onChange={(e) => change(setLoad)(e.target.value)} /></label>
        <label>Peak load (A, optional)<input type="number" inputMode="decimal" value={peak} placeholder="—" onChange={(e) => change(setPeak)(e.target.value)} /></label>
        <label>Safety margin (%)<input type="number" inputMode="decimal" value={margin} onChange={(e) => change(setMargin)(e.target.value)} /></label>
        <label>Efficiency target (%, optional)<input type="number" inputMode="decimal" value={eff} placeholder="—" onChange={(e) => change(setEff)(e.target.value)} /></label>
        <label>Hottest ambient (°C, optional)<input type="text" inputMode="text" value={ambient} placeholder="—" onChange={(e) => change(setAmbient)(e.target.value)} /></label>
        <label>Heat budget (W, optional)<input type="number" inputMode="decimal" value={heat} placeholder="—" onChange={(e) => change(setHeat)(e.target.value)} /></label>
        <label>Mounting
          <select value={mounting} onChange={(e) => change(setMounting)(e.target.value as PowerRailInputs["mounting"] | "")}>
            <option value="">Any</option>
            <option value="smd">Surface mount (SMD)</option>
            <option value="through_hole">Through-hole</option>
            <option value="module">Module</option>
          </select>
        </label>
      </div>

      <details className="input-checklist" open={checklist.some((i) => i.status !== "done")}>
        <summary>
          Inputs: {checklist.filter((i) => i.status === "done").length} of {checklist.length} given
          {checklist.some((i) => i.status !== "done") && <span> · {checklist.filter((i) => i.status !== "done").length} still open</span>}
        </summary>
        <ul>
          {checklist.map((i) => (
            <li key={i.key} className={`input-${i.status}`}>
              <span className="input-mark" aria-hidden="true">{i.status === "done" ? "✓" : i.status === "assumed" ? "≈" : "○"}</span>
              <div><strong>{i.label}</strong><small>{i.detail}</small></div>
            </li>
          ))}
        </ul>
      </details>

      {!result.ok ? (
        <Notice tone="warn"><ul className="plain-list">{result.errors.map((e) => <li key={e}>{e}</li>)}</ul></Notice>
      ) : (
        <div className="wizard-result" aria-live="polite">
          <p className="topology"><b>{result.topology === "buck" ? "Step-down (buck)" : result.topology === "boost" ? "Step-up (boost)" : "Buck-boost"}</b>: {result.topologyReason}</p>
          <ul className="derived">
            {result.requirements.map((r) => (
              <li key={r.paramKey}>
                <div className="derived-head">
                  <span>{r.label}</span>
                  <b>{r.comparison === "match"
                    ? (r.options ?? []).map((o) => MOUNTING_LABEL[o] ?? o).join(" or ")
                    : r.min !== undefined && r.max !== undefined && r.min !== r.max ? `${r.min}–${r.max} ${r.unit}` : `${r.value ?? r.min}${r.unit === "%" ? "%" : ` ${r.unit}`}`}</b>
                </div>
                <small>{r.rationale}</small>
              </li>
            ))}
          </ul>
          {result.ldoHint && <Notice>{result.ldoHint}</Notice>}
          <ul className="plain-list wizard-notes">{result.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          <button className="primary-button" onClick={() => { onSave(inputs); setSaved(true); }}>
            {saved ? "Saved ✓" : "Use these requirements"} {!saved && <ArrowRight size={15} />}
          </button>
        </div>
      )}
    </div>
  );
}
