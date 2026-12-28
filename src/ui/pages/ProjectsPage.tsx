import { useMemo, useState } from "react";
import { ArrowRight, ClipboardPaste, FolderOpen, Lightbulb, Plus } from "lucide-react";
import { getArchitecture } from "../../domain/design/architectures";
import { matchIdea } from "../../domain/design/matchIdea";
import { createProject } from "../../domain/design/projects";
import type { Route } from "../route";
import type { AppStore } from "../state/useAppState";

const EXAMPLES = [
  "FPV quadcopter with a 5 V rail for a camera",
  "Battery-powered soil moisture sensor with LoRa",
  "BLDC motor controller for a small robot",
  "Wi-Fi LED strip controller",
  "Rechargeable USB-C macropad",
  "Smart relay to open my garage door"
];

export default function ProjectsPage({ store, navigate }: { store: AppStore; navigate: (r: Route) => void }) {
  const [idea, setIdea] = useState("");
  const matches = useMemo(() => matchIdea(idea).slice(0, 3), [idea]);
  const projects = [...store.state.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  function start(architectureId?: string) {
    const project = createProject(idea || "Untitled project", architectureId);
    store.update((s) => ({ ...s, projects: [...s.projects, project] }));
    navigate({ page: "project", id: project.id });
  }

  return (
    <section className="page-section">
      <div className="idea-card">
        <div className="eyebrow"><Lightbulb size={14} /> NEW IDEA</div>
        <h1 className="idea-title">What do you want to build?</h1>
        <label className="visually-hidden" htmlFor="idea">Describe your product idea</label>
        <textarea
          id="idea"
          className="usecase-input idea-input"
          rows={3}
          placeholder="Describe it in a sentence, like “a drone that carries a camera for 20 minutes”"
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
        />
        {!idea && (
          <div className="example-chips" aria-label="Example ideas">
            {EXAMPLES.map((ex) => <button key={ex} className="chip" onClick={() => setIdea(ex)}>{ex}</button>)}
          </div>
        )}

        {idea.trim() && (
          <div className="matches">
            {matches.length > 0 ? (
              <>
                <p className="matches-intro">This looks like:</p>
                {matches.map((m, i) => (
                  <div key={m.architecture.id} className={i === 0 ? "match top" : "match"}>
                    <div className="match-copy">
                      <strong>{m.architecture.name}</strong>
                      <span>{m.architecture.subsystems.length} building blocks · matched “{m.matchedKeywords.join("”, “")}”</span>
                    </div>
                    <button className={i === 0 ? "primary-button" : "text-button"} onClick={() => start(m.architecture.id)}>
                      Start project <ArrowRight size={15} />
                    </button>
                  </div>
                ))}
              </>
            ) : (
              <p className="matches-intro">No close match among the reference designs yet. Start a blank project, or browse reference designs for a near fit.</p>
            )}
            <div className="match-alt">
              <button className="text-button" onClick={() => start(undefined)}><Plus size={15} /> Start blank project</button>
              <button className="text-button" onClick={() => navigate({ page: "references" })}>Browse reference designs</button>
            </div>
          </div>
        )}
      </div>

      <div className="section-head list-head">
        <h2>Your projects <span className="muted-count">{projects.length}</span></h2>
        <button className="text-button" onClick={() => navigate({ page: "job" })}><ClipboardPaste size={15} /> Open a job card</button>
      </div>
      {projects.length === 0 ? (
        <div className="empty-card">
          <FolderOpen size={28} />
          <h3>No projects yet</h3>
          <p>Describe an idea above. Projects are saved on this device only, until you share one as a job card.</p>
        </div>
      ) : (
        <ul className="project-list">
          {projects.map((p) => {
            const arch = getArchitecture(p.architectureId);
            const covered = arch ? arch.subsystems.filter((s) => p.shortlist.some((e) => e.subsystemId === s.id)).length : 0;
            return (
              <li key={p.id}>
                <button className="project-row" onClick={() => navigate({ page: "project", id: p.id })}>
                  <div>
                    <strong>{p.name}</strong>
                    <span>{arch ? arch.name : "No reference design"} · updated {new Date(p.updatedAt).toLocaleDateString()}</span>
                  </div>
                  {arch && <span className="progress-chip">{covered}/{arch.subsystems.length} blocks</span>}
                  <ArrowRight size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
