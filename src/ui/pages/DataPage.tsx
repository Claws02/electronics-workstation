import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { PageHeader } from "../components/common";
import { applyBackup, backupFileName, countsOf, makeBackup, parseBackup, type BackupCounts, type ParsedBackup } from "../state/backup";
import type { AppStore } from "../state/useAppState";

/**
 * "Your data": what is stored on this device, a one-file backup to download,
 * and restoring or merging a backup (e.g. from a phone onto a computer).
 * Logic lives in state/backup.ts; this page only wires it to the browser.
 */

function CountList({ counts }: { counts: BackupCounts }) {
  const rows: Array<[string, number]> = [
    ["Projects", counts.projects],
    ["Chosen parts (decisions)", counts.decisions],
    ["Parts you entered", counts.userParts],
    ["Edited requirement sets", counts.requirementSets],
    ["Parts in Compare", counts.compareIds]
  ];
  return (
    <dl className="data-counts">
      {rows.map(([label, n]) => (
        <div key={label}><dt>{label}</dt><dd>{n}</dd></div>
      ))}
    </dl>
  );
}

export default function DataPage({ store }: { store: AppStore }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; parsed: ParsedBackup } | undefined>();
  const [result, setResult] = useState<string | undefined>();

  function exportFile() {
    const blob = new Blob([JSON.stringify(makeBackup(store.state), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFileName();
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setResult("Backup downloaded. Keep it somewhere safe, or open this page on your other device and import it.");
  }

  async function pickFile(file: File | undefined) {
    setResult(undefined);
    if (!file) return;
    const text = await file.text();
    setPending({ name: file.name, parsed: parseBackup(text) });
    if (fileRef.current) fileRef.current.value = "";
  }

  function apply(mode: "merge" | "replace") {
    if (!pending?.parsed.ok) return;
    if (mode === "replace" && !window.confirm("Replace everything on this device with this backup? Projects and parts that are only on this device will be lost.")) return;
    const { state, report } = applyBackup(store.state, pending.parsed.backup, mode);
    store.update(() => state);
    setPending(undefined);
    setResult(mode === "replace"
      ? "This device now holds exactly what was in the backup."
      : `Merged. Added ${report.added.projects} project(s) and ${report.added.userParts} part(s); updated ${report.updated.projects} project(s) and ${report.updated.userParts} part(s) with newer copies; kept ${report.keptLocal.projects + report.keptLocal.userParts} item(s) where this device's copy was newer.` +
        (report.keptLocal.requirementSets ? ` Your requirement edits on this device were kept for ${report.keptLocal.requirementSets} categor${report.keptLocal.requirementSets === 1 ? "y" : "ies"}.` : ""));
  }

  const parsed = pending?.parsed;

  return (
    <section className="page-section">
      <PageHeader eyebrow="YOUR DATA" title={<>Your work, <em>in one file.</em></>} intro="Everything is saved in this browser only. Download a backup to keep it safe or to move it to another device." />

      <div className="form-card data-card">
        <h2>On this device</h2>
        <CountList counts={countsOf(store.state)} />
        <div className="form-actions">
          <button className="primary-button" onClick={exportFile}><Download size={15} /> Download backup</button>
        </div>
      </div>

      <div className="form-card data-card">
        <h2>Import a backup</h2>
        <p className="muted">Choose a backup file made by this app. You'll see what's in it before anything changes.</p>
        <label className="file-pick">
          <Upload size={15} /> Choose backup file
          <input ref={fileRef} type="file" accept="application/json,.json" aria-label="Choose backup file" onChange={(e) => void pickFile(e.target.files?.[0])} />
        </label>

        {parsed && !parsed.ok && <div className="banner banner-error" role="alert"><span>{parsed.error}</span></div>}
        {parsed && parsed.ok && (
          <div className="import-preview" aria-live="polite">
            <p><strong>{pending!.name}</strong> · made {parsed.backup.exportedAt ? new Date(parsed.backup.exportedAt).toLocaleString() : "at an unknown time"} with app {parsed.backup.appVersion}</p>
            <CountList counts={parsed.counts} />
            {parsed.warnings.length > 0 && <ul className="import-warnings">{parsed.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
            <div className="form-actions">
              <button className="primary-button" onClick={() => apply("merge")}>Merge into this device</button>
              <button className="danger-button" onClick={() => apply("replace")}>Replace this device's data</button>
              <button className="link-button" onClick={() => setPending(undefined)}>Cancel</button>
            </div>
            <small className="muted">Merge adds what's new; when the same project or part is on both, the most recently changed copy wins. Your requirement edits on this device are kept.</small>
          </div>
        )}
        {result && <div className="banner" role="status"><span>{result}</span></div>}
      </div>
    </section>
  );
}
