import { useEffect, useRef, useState } from "react";
import { Activity, ArrowDownUp, ChevronRight, Database, GraduationCap, HardDrive, Library, Lightbulb, Menu, Search, X, Zap } from "lucide-react";
import { buildCatalog } from "./data/catalog";
import { getArchitecture } from "./domain/design/architectures";
import { schemaRegistry } from "./domain/schema";
import ComparePage from "./ui/pages/ComparePage";
import DataPage from "./ui/pages/DataPage";
import JobPage from "./ui/pages/JobPage";
import LearnPage from "./ui/pages/LearnPage";
import PartFormPage from "./ui/pages/PartFormPage";
import PartsDbPage from "./ui/pages/PartsDbPage";
import PartsPage from "./ui/pages/PartsPage";
import ProjectPage from "./ui/pages/ProjectPage";
import ProjectsPage from "./ui/pages/ProjectsPage";
import { ReferencePage, ReferencesPage } from "./ui/pages/ReferencesPages";
import RoadmapPage from "./ui/pages/RoadmapPage";
import { navSection, type Route } from "./ui/route";
import { APP_VERSION } from "./ui/state/backup";
import { useAppState } from "./ui/state/useAppState";
import { useRoute } from "./ui/useRoute";

type Section = ReturnType<typeof navSection>;

const NAV_ITEMS: Array<{ section: Section; label: string; route: Route; icon: typeof Search }> = [
  { section: "projects", label: "Projects", route: { page: "projects" }, icon: Lightbulb },
  { section: "parts", label: "Find parts", route: { page: "parts" }, icon: Search },
  { section: "db", label: "Parts database", route: { page: "db" }, icon: Database },
  { section: "learn", label: "Learn", route: { page: "learn" }, icon: GraduationCap },
  { section: "compare", label: "Compare", route: { page: "compare" }, icon: ArrowDownUp },
  { section: "references", label: "Reference designs", route: { page: "references" }, icon: Library },
  { section: "data", label: "Your data", route: { page: "data" }, icon: HardDrive },
  { section: "roadmap", label: "Roadmap", route: { page: "roadmap" }, icon: Activity }
];

export default function App() {
  const store = useAppState();
  const [route, navigate] = useRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const section = navSection(route);
  const compareCount = store.state.compareIds.length;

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

  function go(r: Route) {
    setMenuOpen(false);
    navigate(r);
  }

  const title = pageTitle(route, store.state.projects);

  return (
    <div className="app-shell">
      <header className="mobile-header">
        <button ref={menuButtonRef} className="icon-button" aria-label="Open navigation menu" aria-expanded={menuOpen} aria-controls="app-drawer" onClick={() => setMenuOpen(true)}><Menu size={22} /></button>
        <div className="mobile-title">{title}</div>
        <button className="mobile-compare" aria-label={`Compare, ${compareCount} selected`} onClick={() => go({ page: "compare" })}><ArrowDownUp size={18} /><span>{compareCount}</span></button>
      </header>
      <div className={menuOpen ? "drawer-scrim visible" : "drawer-scrim"} onClick={closeMenu} aria-hidden="true" />

      <aside id="app-drawer" ref={drawerRef} className={menuOpen ? "sidebar open" : "sidebar"} aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark"><Zap size={21} /></div>
          <div><strong>CIRCUIT</strong><span>INTELLIGENCE</span></div>
          <button className="icon-button drawer-close" aria-label="Close navigation menu" onClick={closeMenu}><X size={20} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav>
          {NAV_ITEMS.map(({ section: s, label, route: r, icon: Icon }) => (
            <button key={s} className={section === s ? "nav-item active" : "nav-item"} aria-current={section === s ? "page" : undefined} onClick={() => go(r)}>
              <Icon size={17} /> {label}{s === "compare" && <span className="nav-count">{compareCount}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="data-status"><span className="pulse-dot" /> Saved on this device</div>
          <p>{store.state.projects.length} project(s) · {buildCatalog(store.state.userParts).components.length} parts</p>
          <div className="version">FOUNDATION BUILD {APP_VERSION}</div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">Workspace <ChevronRight size={14} /> <span>{title}</span></div>
        </header>

        {store.saveError && (
          <div className="banner banner-error" role="alert">
            <span>{store.saveError}</span>
            <button className="text-button" onClick={store.retrySave}>Retry</button>
          </div>
        )}
        {store.notice && (
          <div className="banner" role="status">
            <span>{store.notice}</span>
            <button className="text-button" onClick={store.dismissNotice}>OK</button>
          </div>
        )}

        {route.page === "projects" && <ProjectsPage store={store} navigate={navigate} />}
        {route.page === "project" && <ProjectPage key={route.id} store={store} navigate={navigate} id={route.id} />}
        {route.page === "parts" && <PartsPage store={store} navigate={navigate} route={route} />}
        {route.page === "partForm" && <PartFormPage key={route.id ?? "new"} store={store} navigate={navigate} route={route} />}
        {route.page === "compare" && <ComparePage store={store} navigate={navigate} />}
        {route.page === "references" && <ReferencesPage navigate={navigate} />}
        {route.page === "reference" && <ReferencePage id={route.id} store={store} navigate={navigate} />}
        {route.page === "db" && <PartsDbPage navigate={navigate} route={route} />}
        {route.page === "learn" && <LearnPage navigate={navigate} />}
        {route.page === "roadmap" && <RoadmapPage />}
        {route.page === "data" && <DataPage store={store} />}
        {route.page === "job" && <JobPage key={route.code ?? "open"} store={store} navigate={navigate} code={route.code} />}

        <footer><span>CIRCUIT INTELLIGENCE WORKSTATION</span><span>Engineering decisions require primary-source verification.</span></footer>
      </main>
    </div>
  );
}

function pageTitle(route: Route, projects: { id: string; name: string }[]): string {
  switch (route.page) {
    case "projects": return "Projects";
    case "project": return projects.find((p) => p.id === route.id)?.name || "Project";
    case "parts": return route.category ? schemaRegistry.latest(route.category)?.label.split(" / ")[0] ?? "Find parts" : "Find parts";
    case "partForm": return route.id ? "Edit part" : "Add a part";
    case "compare": return "Compare";
    case "references": return "Reference designs";
    case "reference": return getArchitecture(route.id)?.name ?? "Reference design";
    case "db": return "Parts database";
    case "learn": return "Learn";
    case "roadmap": return "Roadmap";
    case "data": return "Your data";
    case "job": return "Job card";
  }
}
