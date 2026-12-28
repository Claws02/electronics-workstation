import { useEffect, useState } from "react";
import { ArrowLeft, FileUp } from "lucide-react";
import { getArchitecture } from "../../domain/design/architectures";
import type { FieldDiff } from "../../domain/design/job";
import { MessageList, ResultsView } from "../components/JobCardPanel";
import { Notice, PageHeader } from "../components/common";
import type { Route } from "../route";
import { openCard, previewCard, readCard, type ParsedCard, type Picks } from "../state/jobCard";
import type { AppStore } from "../state/useAppState";

/** Opens a job card from a link, a paste or a file, and shows what it changes before anything is saved. */

function Changes({ title, rows, show }: { title: string; rows: FieldDiff[]; show: (d: FieldDiff) => string }) {
  if (!rows.length) return null;
  return (
    <div>
      <h3>{title}</h3>
      <ul className="plain-list">{rows.map((d) => <li key={`${d.path}${d.mine}${d.theirs}`}><b>{d.label}:</b> {show(d)}</li>)}</ul>
    </div>
  );
}

export default function JobPage({ store, navigate, code }: { store: AppStore; navigate: (r: Route) => void; code?: string }) {
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<ParsedCard | undefined>();
  const [picks, setPicks] = useState<Picks>({});

  async function read(source: string) {
    setPicks({});
    setParsed(await readCard(source));
  }

  useEffect(() => {
    if (!code) return;
    let current = true;
    void readCard(code).then((r) => { if (current) setParsed(r); });
    return () => { current = false; };
  }, [code]);

  const card = parsed?.ok ? parsed.card : undefined;
  const preview = card ? previewCard(store.state, card, picks) : undefined;

  function apply() {
    if (!card) return;
    store.update((s) => openCard(s, card, picks));
    navigate({ page: "project", id: card.projectId });
  }

  return (
    <section className="page-section">
      <button className="back-link" onClick={() => navigate({ page: "projects" })}><ArrowLeft size={15} /> Projects</button>
      <PageHeader eyebrow="JOB CARD" title={<>Open a <em>job card.</em></>} intro="Paste a card or choose its file. You'll see what it changes before anything is saved." />

      <div className="form-card data-card">
        {parsed && !parsed.ok && <div className="banner banner-error" role="alert"><span>{parsed.error}</span></div>}

        {card && preview && parsed?.ok ? (
          <div className="job-preview" aria-live="polite">
            <h2>{card.core.name}</h2>
            <p className="muted">Saved {new Date(card.savedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} by {card.savedBy === "workshop" ? "Claude" : "the workstation"}</p>
            {parsed.warnings.length > 0 && <Notice tone="warn"><ul className="plain-list">{parsed.warnings.map((w) => <li key={w}>{w}</li>)}</ul></Notice>}

            {!preview.existing && (
              <>
                <p>This project isn't on this device yet, so it will be added.</p>
                {card.core.idea && <p>“{card.core.idea}”</p>}
                <p className="muted">{getArchitecture(card.core.architectureId)?.name ?? "No reference design yet"} · {Object.keys(card.core.decisions).length} part(s) chosen</p>
              </>
            )}
            {preview.upToDate && <p>You already have everything on this card.</p>}
            <Changes title="Changes from the card" rows={preview.merge.incoming} show={(d) => `${d.mine} → ${d.theirs}`} />
            <Changes title="Your changes, kept" rows={preview.merge.kept} show={(d) => d.mine} />

            {preview.merge.conflicts.length > 0 && (
              <div>
                <h3>Pick one for each</h3>
                <p className="muted">{preview.noHistory ? "This card and your copy differ, and there's no earlier card to compare them with." : "These changed both here and on the card."} Yours stays unless you pick the card's.</p>
                {preview.merge.conflicts.map((d) => (
                  <fieldset key={d.path} className="job-conflict">
                    <legend>{d.label}</legend>
                    {(["mine", "theirs"] as const).map((side) => (
                      <label key={side}>
                        <input type="radio" name={d.path} checked={(picks[d.path] ?? "mine") === side} onChange={() => setPicks((p) => ({ ...p, [d.path]: side }))} />
                        <span><small>{side === "mine" ? "Yours" : "On the card"}</small>{d[side]}</span>
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
            )}
            {preview.newResults && card.job.results && <ResultsView results={card.job.results} />}
            {preview.newMessages.length > 0 && <MessageList messages={preview.newMessages} />}

            <div className="form-actions">
              <button className="primary-button" onClick={apply}>{!preview.existing ? "Add this project" : preview.upToDate ? "Go to the project" : "Update my project"}</button>
              <button className="link-button" onClick={() => { setParsed(undefined); setText(""); }}>Open a different card</button>
            </div>
          </div>
        ) : (
          <>
            <label className="field-label" htmlFor="job-text">PASTE THE CARD</label>
            <textarea id="job-text" className="usecase-input" rows={4} placeholder="Paste the whole message with the card in it" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="form-actions">
              <button className="primary-button" disabled={!text.trim()} onClick={() => void read(text)}>Open card</button>
              <label className="file-pick">
                <FileUp size={15} /> Choose the card's file
                <input type="file" accept="application/json,.json,text/plain" aria-label="Choose the card's file" onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void file.text().then(read);
                  e.target.value = "";
                }} />
              </label>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
