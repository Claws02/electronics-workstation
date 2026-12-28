import { useState } from "react";
import { ClipboardCopy, ClipboardPaste, Download, ExternalLink, Share2 } from "lucide-react";
import type { JobMessage, JobResults } from "../../domain/design/job";
import type { Project } from "../../domain/design/projects";
import type { Route } from "../route";
import { addMessage, cardFileName, cardText, makeCard, markShared, type JobCard } from "../state/jobCard";
import type { AppStore } from "../state/useAppState";

/** Sends a project out as a job card, and shows what came back from the design workshop. */

const STATUS_WORD = { pass: "Pass", test: "Test it", fail: "Fail" } as const;

export function ResultsView({ results }: { results: JobResults }) {
  const n = (s: "pass" | "test" | "fail") => results.checks.filter((c) => c.status === s).length;
  const open = results.checks.filter((c) => c.status !== "pass");
  return (
    <div className="job-results">
      <h4>{results.title}</h4>
      <p><strong>{results.verdict}</strong> · {n("pass")} pass, {n("test")} to test, {n("fail")} fail · {new Date(results.reviewedAt).toLocaleDateString()}</p>
      {open.length > 0 && (
        <ul className="job-checks">
          {open.map((c) => <li key={c.need}><span className={`job-mark ${c.status}`}>{STATUS_WORD[c.status]}</span><span><b>{c.need}</b>{c.result && <small>{c.result}</small>}</span></li>)}
        </ul>
      )}
      {results.parts.length > 0 && (
        <details className="block-details">
          <summary>Parts the workshop picked ({results.parts.length})</summary>
          <ul className="plain-list">{results.parts.map((p) => <li key={p.slot}><b>{p.slot}:</b> {p.part}{p.price && ` · ${p.price}`}{p.note && ` · ${p.note}`}</li>)}</ul>
        </details>
      )}
      {results.links.length > 0 && (
        <div className="job-links">
          {results.links.map((l) => <a key={l.url} className="text-button" href={l.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> {l.label} <small>{new URL(l.url).host}</small></a>)}
        </div>
      )}
    </div>
  );
}

export function MessageList({ messages }: { messages: JobMessage[] }) {
  return (
    <ul className="job-messages">
      {messages.map((m) => <li key={m.id} className={m.by}><small>{m.by === "you" ? "You" : "Claude"} · {new Date(m.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</small><p>{m.text}</p></li>)}
    </ul>
  );
}

function fileOf(card: JobCard): File {
  return new File([JSON.stringify(card, null, 1)], cardFileName(card), { type: "application/json" });
}

function canShareFiles(): boolean {
  try {
    return typeof navigator.canShare === "function" && navigator.canShare({ files: [new File(["{}"], "job.json", { type: "application/json" })] });
  } catch {
    return false;
  }
}

/** Safari only lets a tap write to the clipboard if the write starts at once, so the text is handed over as a promise. */
async function copy(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
      return;
    } catch {
      // Older browsers refuse a promise here; plain text below still works in them.
    }
  }
  await navigator.clipboard.writeText(await text);
}

export default function JobCardPanel({ store, project, navigate }: { store: AppStore; project: Project; navigate: (r: Route) => void }) {
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ text: string; error?: boolean } | undefined>();
  const [sharing] = useState(canShareFiles);
  const job = project.job;

  /** Puts the typed message on the card, and remembers the card so it can be merged when it comes back. */
  function build(): JobCard {
    const withNote = note.trim() ? addMessage(project, note) : project;
    const card = makeCard(store.state, withNote);
    const sent = markShared(withNote, card.cardId);
    store.update((s) => ({ ...s, projects: s.projects.map((p) => (p.id === project.id ? sent : p)) }));
    setNote("");
    return card;
  }

  async function share() {
    try {
      const card = build();
      await navigator.share({ files: [fileOf(card)], title: card.core.name });
      setStatus({ text: "Card shared." });
    } catch (e) {
      setStatus((e as Error).name === "AbortError" ? { text: "Nothing was shared." } : { text: "This browser couldn't share the card. Copy it or save the file instead.", error: true });
    }
  }

  async function copyCard() {
    try {
      await copy(cardText(build()));
      setStatus({ text: "Copied. Paste it into your chat with Claude." });
    } catch {
      setStatus({ text: "This browser wouldn't copy the card. Save the file instead.", error: true });
    }
  }

  function saveFile() {
    const file = fileOf(build());
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus({ text: `Saved as ${file.name}. Attach it in your chat with Claude.` });
  }

  return (
    <section className="form-card job-card" aria-labelledby="job-card-title">
      <h2 id="job-card-title">Job card</h2>
      <p className="muted">This project as one card that you and Claude both edit. Send it over, and open the one that comes back.</p>

      {job?.results && <ResultsView results={job.results} />}
      {job && job.messages.length > 0 && <MessageList messages={job.messages} />}

      <label className="field-label" htmlFor="job-note">MESSAGE TO CLAUDE (OPTIONAL)</label>
      <textarea id="job-note" className="usecase-input" rows={2} placeholder="e.g. size the enclosure for these parts" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="form-actions">
        {sharing && <button className="primary-button" onClick={() => void share()}><Share2 size={15} /> Share card</button>}
        <button className={sharing ? "text-button" : "primary-button"} onClick={() => void copyCard()}><ClipboardCopy size={15} /> Copy card</button>
        <button className="text-button" onClick={saveFile}><Download size={15} /> Save file</button>
        <button className="text-button" onClick={() => navigate({ page: "job" })}><ClipboardPaste size={15} /> Open the card that came back</button>
      </div>
      {status && <div className={status.error ? "banner banner-error" : "banner"} role={status.error ? "alert" : "status"}><span>{status.text}</span></div>}
    </section>
  );
}
