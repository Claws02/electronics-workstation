import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowDownUp, BookOpen, Boxes, ChevronRight, CircleHelp, Database, FileText, Filter, Gauge, Layers3, Menu, Search, ShieldCheck, SlidersHorizontal, Sparkles, X, Zap } from "lucide-react";
import { sampleComponents } from "./data/sampleComponents";
import { rankCandidates } from "./domain/evaluate";
import { buildComparison } from "./domain/compare";
import type { ComponentRequirement } from "./domain/types";
import StatusPill from "./components/StatusPill";

type Tab = "discover" | "compare" | "library" | "roadmap";

const NAV_ITEMS: Array<{ tab: Tab; label: string; title: string; icon: typeof Search }> = [
  { tab: "discover", label: "Component discovery", title: "Component discovery", icon: Search },
  { tab: "compare", label: "Compare components", title: "Comparison", icon: ArrowDownUp },
  { tab: "library", label: "Component library", title: "Library", icon: Database },
  { tab: "roadmap", label: "Development roadmap", title: "Roadmap", icon: Activity }
];

const starterRequirements: ComponentRequirement[] = [
  { key: "inputVoltageMin", label: "Minimum input voltage", operator: "lte", value: 18, unit: "V", required: false, weight: 1 },
  { key: "inputVoltageMax", label: "Maximum input voltage", operator: "gte", value: 25.2, unit: "V", required: false, weight: 2 },
  { key: "outputCurrent", label: "Output current capability", operator: "gte", value: 5, unit: "A", required: true, weight: 5 }
];

export default function App() {
  const [tab, setTab] = useState<Tab>("discover");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All categories");
  const [selectedIds, setSelectedIds] = useState<string[]>(["sample-ti-tps54360", "sample-stm32g431"]);
  const [showRequirements, setShowRequirements] = useState(false);
  const [requirements, setRequirements] = useState<ComponentRequirement[]>(starterRequirements);
  const [useCase, setUseCase] = useState("6S drone power distribution / regulated 5V rail");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  const categories = ["All categories", ...Array.from(new Set(sampleComponents.map(c => c.category)))];

  const filtered = useMemo(() => sampleComponents.filter(c => {
    const q = query.toLowerCase();
    const matchesQuery = !q || [c.name, c.manufacturer, c.manufacturerPartNumber, c.category, ...c.tags].join(" ").toLowerCase().includes(q);
    const matchesCategory = category === "All categories" || c.category === category;
    return matchesQuery && matchesCategory;
  }), [query, category]);

  const ranked = useMemo(() => rankCandidates(filtered, requirements), [filtered, requirements]);
  const selected = sampleComponents.filter(c => selectedIds.includes(c.id));
  const comparison = buildComparison(selected);

  // Mobile navigation drawer: lock page scroll, close on Escape, move focus in and back out.
  useEffect(() => {
    if (!menuOpen) return;
    document.body.classList.add("drawer-open");
    drawerRef.current?.querySelector<HTMLButtonElement>(".nav-item.active")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeMenu(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("drawer-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function closeMenu() {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  }

  function goTo(next: Tab) {
    setTab(next);
    setMenuOpen(false);
    window.scrollTo({ top: 0 });
  }

  const pageTitle = NAV_ITEMS.find(n => n.tab === tab)!.title;

  function toggleSelected(id: string) {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }

  function updateRequirement(index: number, field: "value" | "required", value: string | boolean) {
    setRequirements(prev => prev.map((r, i) => i === index ? {
      ...r,
      [field]: field === "value" ? Number(value) : value
    } : r));
  }

  return (
    <div className="app-shell">
      <header className="mobile-header">
        <button ref={menuButtonRef} className="icon-button" aria-label="Open navigation menu" aria-expanded={menuOpen} aria-controls="app-drawer" onClick={() => setMenuOpen(true)}><Menu size={22}/></button>
        <div className="mobile-title">{pageTitle}</div>
        <button className="mobile-compare" aria-label={`Comparison, ${selectedIds.length} selected`} onClick={() => goTo("compare")}><ArrowDownUp size={18}/><span>{selectedIds.length}</span></button>
      </header>
      <div className={menuOpen ? "drawer-scrim visible" : "drawer-scrim"} onClick={closeMenu} aria-hidden="true"/>

      <aside id="app-drawer" ref={drawerRef} className={menuOpen ? "sidebar open" : "sidebar"} aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark"><Zap size={21} /></div>
          <div><strong>CIRCUIT</strong><span>INTELLIGENCE</span></div>
          <button className="icon-button drawer-close" aria-label="Close navigation menu" onClick={closeMenu}><X size={20}/></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {NAV_ITEMS.map(({ tab: t, label, icon: Icon }) => (
            <button key={t} className={tab === t ? "nav-item active" : "nav-item"} aria-current={tab === t ? "page" : undefined} onClick={() => goTo(t)}>
              <Icon size={17}/> {label}{t === "compare" && <span className="nav-count">{selectedIds.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="data-status"><span className="pulse-dot"/> Local prototype</div>
          <p>Seed catalog · {sampleComponents.length} sample records</p>
          <div className="version">FOUNDATION BUILD 0.1.0</div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">Engineering workspace <ChevronRight size={14}/> <span>{pageTitle}</span></div>
          <div className="top-actions"><span className="local-badge"><span/> Personal workspace</span><div className="avatar">EL</div></div>
        </header>

        {tab === "discover" && <>
          <section className="hero">
            <div className="eyebrow"><Sparkles size={14}/> REQUIREMENTS-FIRST ENGINEERING</div>
            <h1>Find the right component.<br/><em>Prove it fits.</em></h1>
            <p>Search the component universe by what your design needs to do. Compare real engineering parameters, expose missing data, and make better-informed selections.</p>
          </section>

          <section className="requirements-card">
            <div className="section-head">
              <div><div className="eyebrow">01 / DEFINE THE DESIGN</div><h2>What are you building?</h2></div>
              <button className="text-button" onClick={() => setShowRequirements(!showRequirements)}><SlidersHorizontal size={15}/>{showRequirements ? "Hide requirements" : "Edit requirements"}</button>
            </div>
            <label className="field-label" htmlFor="use-case">USE CASE / DESIGN CONTEXT</label>
            <textarea id="use-case" className="usecase-input" rows={2} value={useCase} onChange={e => setUseCase(e.target.value)} />
            <div className="requirement-chips">
              <span><Zap size={13}/> Power electronics</span><span><ShieldCheck size={13}/> Compatibility screening</span><span><Gauge size={13}/> Parameter matching</span>
            </div>
            {showRequirements && <div className="requirement-editor">
              <div className="editor-title">Starter constraints <small>Illustrative schema; add category-specific templates as the catalog grows.</small></div>
              {requirements.map((r, i) => <div className="requirement-row" key={r.key}>
                <div><strong>{r.label}</strong><small>{r.key} · {r.operator} {r.unit}</small></div>
                <input type="number" inputMode="decimal" aria-label={`${r.label} (${r.unit})`} value={Number(r.value ?? 0)} onChange={e => updateRequirement(i, "value", e.target.value)} />
                <label className="check-label"><input type="checkbox" checked={r.required} onChange={e => updateRequirement(i, "required", e.target.checked)}/> Required</label>
              </div>)}
              <p className="micro-note">Important: the starter evaluator is a demonstration of requirements matching, not a validated circuit design checker. Missing data is treated as unknown, never as a pass.</p>
            </div>}
          </section>

          <section className="results-section">
            <div className="section-head result-head">
              <div><div className="eyebrow">02 / DISCOVER CANDIDATES</div><h2>Component explorer <span className="muted-count">{filtered.length} records</span></h2></div>
              <button className="filter-button" onClick={() => {setQuery("");setCategory("All categories");}}><Filter size={15}/> Clear filters</button>
            </div>
            <div className="search-controls">
              <div className="searchbox"><Search size={18}/><input aria-label="Search components" type="search" enterKeyHint="search" placeholder="Search MPN, manufacturer, category, capability..." value={query} onChange={e => setQuery(e.target.value)}/><kbd aria-hidden="true">⌘ K</kbd></div>
              <select aria-label="Filter by category" value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select>
            </div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>COMPONENT / MANUFACTURER</th><th>KEY PARAMETERS</th><th>DATA QUALITY</th><th>FIT STATUS</th><th></th></tr></thead>
                <tbody>
                  {ranked.map(item => <tr key={item.component.id}>
                    <td className="cell-part"><div className="part-name">{item.component.name}</div><div className="part-meta">{item.component.manufacturer} · {item.component.manufacturerPartNumber}</div><div className="part-tags">{item.component.tags.slice(0,3).map(t => <span key={t}>{t}</span>)}</div></td>
                    <td data-label="Key parameters"><div className="parameter-list">{Object.entries(item.component.specifications).slice(0,3).map(([k,v]) => <span key={k}>{k}: <b>{String(v.value)} {v.unit ?? ""}</b></span>)}</div></td>
                    <td data-label="Data quality"><div className="quality"><div className="quality-track"><span style={{width: `${item.component.dataCompleteness}%`}}/></div><small>{item.component.dataCompleteness}% complete</small></div></td>
                    <td data-label="Fit status"><StatusPill status={item.status}/><div className="score">{item.score}/100 match score*</div></td>
                    <td className="cell-action"><button aria-pressed={selectedIds.includes(item.component.id)} className={selectedIds.includes(item.component.id) ? "select-button selected" : "select-button"} onClick={() => toggleSelected(item.component.id)}>{selectedIds.includes(item.component.id) ? "Added" : "Compare"}</button></td>
                  </tr>)}
                </tbody>
              </table>
              {ranked.length === 0 && <div className="empty">No components match this search. Try a broader term or another category.</div>}
            </div>
            <p className="disclaimer">*Match score is a basic weighted demonstration, not a probability of design success. Sample catalog values are unverified. Confirm every selection against current primary documentation.</p>
          </section>
        </>}

        {tab === "compare" && <section className="page-section">
          <div className="eyebrow">ENGINEERING WORKSPACE / COMPARISON</div><h1>Compare <em>specifications.</em></h1>
          <p className="page-intro">A normalized side-by-side view. Missing values remain visible instead of being silently omitted.</p>
          <div className="compare-header"><strong>{selected.length} components selected</strong><button className="text-button" onClick={() => setSelectedIds([])}>Clear selection</button></div>
          {selected.length < 2 ? <div className="empty-card"><Boxes size={28}/><h3>Select at least two components</h3><p>Return to Component discovery and add candidates to the comparison set.</p><button className="primary-button" onClick={() => goTo("discover")}>Find components</button></div> :
            <div className="comparison-table"><table><thead><tr><th>SPECIFICATION</th>{selected.map(c => <th key={c.id}>{c.manufacturerPartNumber}<small>{c.manufacturer}</small></th>)}</tr></thead><tbody>{comparison.map(row => <tr key={row.key}><td>{row.label}</td>{row.values.map(v => <td key={v.componentId} data-label={selected.find(c => c.id === v.componentId)?.manufacturerPartNumber}><strong>{v.value}</strong><small>{v.confidence}</small></td>)}</tr>)}</tbody></table></div>}
          <div className="notice"><CircleHelp size={17}/><div><strong>Comparison is not compatibility certification.</strong><p>Different components expose different specifications. A complete comparison requires category-specific schemas, operating-condition alignment, and rule-based checks.</p></div></div>
        </section>}

        {tab === "library" && <section className="page-section">
          <div className="eyebrow">KNOWLEDGE BASE / CATALOG</div><h1>The component <em>library.</em></h1>
          <p className="page-intro">A universal catalog architecture, seeded with a few illustrative records. Production ingestion is intentionally not connected yet.</p>
          <div className="stat-grid"><div><Database/><strong>{sampleComponents.length}</strong><span>Seed records</span></div><div><Layers3/><strong>{new Set(sampleComponents.map(c => c.family)).size}</strong><span>Component families</span></div><div><FileText/><strong>{sampleComponents.reduce((n,c)=>n+c.sources.length,0)}</strong><span>Source records</span></div><div><ShieldCheck/><strong>0</strong><span>Production-verified</span></div></div>
          <div className="library-list">{sampleComponents.map(c => <div className="library-item" key={c.id}><div className="component-icon"><Boxes size={19}/></div><div className="library-main"><strong>{c.name}</strong><span>{c.manufacturer} · {c.manufacturerPartNumber} · {c.category}</span></div><span className="unknown-pill">Demo data</span><a href={c.productUrl} target="_blank" rel="noreferrer">Manufacturer page ↗</a></div>)}</div>
          <div className="notice"><BookOpen size={17}/><div><strong>Data model principle</strong><p>Component identity, normalized specifications, raw source documents, lifecycle events, commercial offers, and engineering relationships should be stored as separate records.</p></div></div>
        </section>}

        {tab === "roadmap" && <section className="page-section">
          <div className="eyebrow">PRODUCT PLAN / FOUNDATION</div><h1>Build the <em>engineering core.</em></h1>
          <p className="page-intro">The order matters: reliable data and explicit rules must precede AI-generated recommendations.</p>
          <div className="roadmap">
            {[
              ["01","Canonical component model","Define universal identity, category schemas, units, conditions, provenance, lifecycle, and revision history.","In starter"],
              ["02","Requirements and comparison engine","Category-specific requirements, hard constraints, soft preferences, unknown handling, and explainable scoring.","Prototype"],
              ["03","Verified data ingestion","Manufacturer/distributor APIs, datasheet extraction, deduplication, source confidence, and update history.","Next"],
              ["04","Engineering rule packs","Power, analog, digital, RF, sensing, protection, thermal, PCB, and electromechanical compatibility rules.","Next"],
              ["05","Project and BOM workspace","Project context, candidate sets, substitutions, design revisions, BOM exports, and audit trail.","Planned"],
              ["06","Research intelligence","PCNs, lifecycle alerts, research monitoring, roadmap tracking, and evidence-based forecasts.","Planned"],
              ["07","Commercial platform foundation","Authentication, tenant isolation, permissions, API, usage controls, and licensing.","Later"]
            ].map(([n,title,desc,state]) => <div className="roadmap-item" key={n}><div className="roadmap-number">{n}</div><div className="roadmap-copy"><strong>{title}</strong><p>{desc}</p></div><span className="roadmap-state">{state}</span></div>)}
          </div>
        </section>}

        <footer><span>CIRCUIT INTELLIGENCE WORKSTATION</span><span>Engineering decisions require primary-source verification.</span></footer>
      </main>
    </div>
  );
}
