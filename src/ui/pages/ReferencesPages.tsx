import { ArrowLeft, ArrowRight, ExternalLink, Search } from "lucide-react";
import { getArchitecture, REFERENCE_ARCHITECTURES } from "../../domain/design/architectures";
import { createProject } from "../../domain/design/projects";
import { schemaRegistry } from "../../domain/schema";
import { Notice, PageHeader } from "../components/common";
import type { Route } from "../route";
import type { AppStore } from "../state/useAppState";

export function ReferencesPage({ navigate }: { navigate: (r: Route) => void }) {
  return (
    <section className="page-section">
      <PageHeader eyebrow="REFERENCE DESIGNS" title={<>How things are <em>usually built.</em></>}
        intro="Common architectures with their building blocks, the decisions that matter, and open-source projects to study." />
      <div className="reference-grid">
        {REFERENCE_ARCHITECTURES.map((a) => (
          <button key={a.id} className="reference-card" onClick={() => navigate({ page: "reference", id: a.id })}>
            <strong>{a.name}</strong>
            <span>{a.summary}</span>
            <small>{a.subsystems.length} building blocks <ArrowRight size={13} /></small>
          </button>
        ))}
      </div>
      <Notice>These are general engineering patterns, not verified designs or teardowns of specific products.</Notice>
    </section>
  );
}

export function ReferencePage({ id, store, navigate }: { id: string; store: AppStore; navigate: (r: Route) => void }) {
  const a = getArchitecture(id);
  if (!a) {
    return <section className="page-section"><div className="empty-card"><h3>Reference design not found</h3><button className="primary-button" onClick={() => navigate({ page: "references" })}>All reference designs</button></div></section>;
  }
  function start() {
    const project = createProject(`My ${a!.name.toLowerCase()}`, a!.id);
    store.update((s) => ({ ...s, projects: [...s.projects, project] }));
    navigate({ page: "project", id: project.id });
  }
  return (
    <section className="page-section">
      <button className="back-link" onClick={() => navigate({ page: "references" })}><ArrowLeft size={15} /> Reference designs</button>
      <PageHeader eyebrow="REFERENCE DESIGN" title={a.name} intro={a.summary}>
        <button className="primary-button" onClick={start}>Start a project from this <ArrowRight size={15} /></button>
      </PageHeader>

      {a.safetyNotes.length > 0 && <Notice tone="warn"><strong>Safety</strong><ul className="plain-list">{a.safetyNotes.map((n) => <li key={n}>{n}</li>)}</ul></Notice>}

      <h2 className="sub-head">Building blocks</h2>
      <ol className="block-diagram">
        {a.subsystems.map((s) => (
          <li key={s.id}>
            <div className="block-head">
              <strong>{s.name}</strong>
              {s.categoryId && <span className="category-chip">{schemaRegistry.latest(s.categoryId)?.label.split(" / ")[0]}</span>}
            </div>
            <p>{s.role}</p>
            <ul className="plain-list">{s.decisions.map((d) => <li key={d}>{d}</li>)}</ul>
            {s.approaches?.map((ap) => <p key={ap.name} className="approach"><b>{ap.name}:</b> {ap.whenToUse}</p>)}
            {s.categoryId && <button className="text-button" onClick={() => navigate({ page: "parts", category: s.categoryId })}><Search size={14} /> Browse {schemaRegistry.latest(s.categoryId)?.label.split(" / ")[0]}</button>}
          </li>
        ))}
      </ol>

      <h2 className="sub-head">Design notes &amp; common pitfalls</h2>
      <ul className="plain-list notes-list">{a.designNotes.map((n) => <li key={n}>{n}</li>)}</ul>

      <h2 className="sub-head">Open-source projects to study</h2>
      <ul className="study-list">
        {a.examplesToStudy.map((ex) => (
          <li key={ex.name}>
            <div><strong>{ex.name}</strong><span>{ex.what}</span></div>
            <a className="link-button" href={`https://github.com/search?q=${encodeURIComponent(ex.name.split(" / ")[0].split(" and ")[0])}&type=repositories`} target="_blank" rel="noreferrer">GitHub <ExternalLink size={13} /></a>
          </li>
        ))}
      </ul>
      <Notice>A general pattern written from common engineering practice, not a verified design. Read each project's own documentation.</Notice>
    </section>
  );
}
