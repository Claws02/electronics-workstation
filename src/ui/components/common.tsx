import type { ReactNode } from "react";
import { CircleCheck, CircleDashed, CircleMinus, CircleX, ExternalLink, Info, TriangleAlert } from "lucide-react";
import { schemaRegistry } from "../../domain/schema";
import { completeness, summarizeSpec } from "../../domain/specs";
import type { DisclosureLevel } from "../../domain/schema/types";
import type { CandidateEvaluation, CheckStatus, ComponentRecord, DataConfidence, RequirementEvaluation } from "../../domain/types";
import { isUserPart } from "../../domain/userParts";
import { DATASHEET_TAG } from "../../data/datasheetParts";

/** Plain-language source confidence. */
export const CONFIDENCE_LABEL: Record<DataConfidence, string> = {
  "manufacturer-verified": "verified (manufacturer)",
  "distributor-listed": "distributor listing",
  community: "community",
  inferred: "inferred",
  "user-entered": "entered by you",
  unverified: "unverified"
};

const STATUS_TEXT: Record<CandidateEvaluation["status"], { label: string; help: string }> = {
  qualified: { label: "Meets requirements", help: "Every must-have check passed on guaranteed values. Still verify against the datasheet." },
  conditional: { label: "Check conditions", help: "Nothing failed, but something needs a closer look: a typical-only value, little margin below an absolute maximum, different test conditions, or lifecycle status." },
  disqualified: { label: "Fails a requirement", help: "At least one must-have check failed. See which one below." },
  "insufficient-data": { label: "Missing data", help: "A must-have spec isn't in the catalog record, so it can't be checked. Missing data is never treated as a pass." }
};

export function StatusPill({ status }: { status: CandidateEvaluation["status"] }) {
  return <span className={`status status-${status}`} title={STATUS_TEXT[status].help}>{STATUS_TEXT[status].label}</span>;
}

export function statusHelp(status: CandidateEvaluation["status"]): string {
  return STATUS_TEXT[status].help;
}

const CHECK_ICON: Record<CheckStatus, ReactNode> = {
  pass: <CircleCheck size={15} className="check-pass" aria-label="Pass" />,
  warning: <TriangleAlert size={15} className="check-warn" aria-label="Warning" />,
  fail: <CircleX size={15} className="check-fail" aria-label="Fail" />,
  unknown: <CircleDashed size={15} className="check-unknown" aria-label="Unknown" />,
  not_applicable: <CircleMinus size={15} className="check-unknown" aria-label="Not applicable" />
};

export function WhyList({ evaluations }: { evaluations: RequirementEvaluation[] }) {
  return (
    <ul className="why-list">
      {evaluations.map((e, i) => (
        <li key={`${e.paramKey}-${i}`}>
          {CHECK_ICON[e.status]}
          <div>
            <strong>{e.label}{e.requirement.required ? "" : " (optional)"}</strong>
            <span>{e.explanation}</span>
            {e.notes.map((n) => <small key={n} className="why-note">{n}</small>)}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Schema for a record (the version it was written against). */
export function schemaOf(c: ComponentRecord) {
  return schemaRegistry.get(c.categoryId, c.schemaVersion) ?? schemaRegistry.latest(c.categoryId);
}

/** Where a record's values came from, in plain words. */
export function sourceKind(c: ComponentRecord): "user" | "datasheet" | "sample" {
  return isUserPart(c) ? "user" : c.tags.includes(DATASHEET_TAG) ? "datasheet" : "sample";
}

export function SourcePill({ component }: { component: ComponentRecord }) {
  switch (sourceKind(component)) {
    case "user": return <span className="unknown-pill user-pill" title="You entered these values from the datasheet.">Entered by you</span>;
    case "datasheet": return <span className="unknown-pill ds-pill" title="Transcribed from the manufacturer datasheet (page noted on each value) but not yet reviewed. Check before design use.">Datasheet · unverified</span>;
    default: return <span className="unknown-pill" title="Illustrative sample record. Values are unverified.">Sample data</span>;
  }
}

const LEVEL_RANK: Record<DisclosureLevel, number> = { simple: 0, engineering: 1, expert: 2 };
/** Is a parameter at this disclosure level shown in the chosen detail view? */
export const shownAt = (paramLevel: DisclosureLevel, view: DisclosureLevel) => LEVEL_RANK[paramLevel] <= LEVEL_RANK[view];

const LEVEL_LABEL: Record<DisclosureLevel, string> = { simple: "Simple", engineering: "Engineering", expert: "Expert" };

/** Simple / Engineering / Expert switch. Hides detail only; checks always use everything. */
export function DetailToggle({ value, onChange }: { value: DisclosureLevel; onChange: (v: DisclosureLevel) => void }) {
  return (
    <div className="detail-toggle" role="radiogroup" aria-label="Detail level">
      {(["simple", "engineering", "expert"] as const).map((l) => (
        <button key={l} type="button" role="radio" aria-checked={value === l} className={value === l ? "on" : undefined} onClick={() => onChange(l)}>{LEVEL_LABEL[l]}</button>
      ))}
    </div>
  );
}

export function PartCard({ component, evaluation, actions, level = "expert" }: { component: ComponentRecord; evaluation?: CandidateEvaluation; actions?: ReactNode; level?: DisclosureLevel }) {
  const schema = schemaOf(component);
  const pct = schema ? completeness(component, schema) : 0;
  const all = (schema?.parameters ?? []).filter((p) => component.specifications[p.key]?.length);
  const rows = all.filter((p) => shownAt(p.level, level));
  const hidden = all.length - rows.length;
  return (
    <article className="part-card">
      <header>
        <div>
          <h3>{component.name}</h3>
          <p>{component.manufacturer} · {component.manufacturerPartNumber}</p>
        </div>
        <SourcePill component={component} />
      </header>
      <dl className="spec-grid">
        {rows.map((p) => (
          <div key={p.key}><dt>{p.label}</dt><dd>{summarizeSpec(p, component.specifications[p.key])}</dd></div>
        ))}
      </dl>
      {hidden > 0 && <small className="more-specs">{hidden} more spec{hidden === 1 ? "" : "s"} in {level === "simple" ? "Engineering" : "Expert"} view</small>}
      <div className="quality" aria-label={`Data completeness ${pct}%`}>
        <div className="quality-track"><span style={{ width: `${pct}%` }} /></div>
        <small>{pct}% of key specs on file</small>
      </div>
      {evaluation && (
        <details className="why">
          <summary><StatusPill status={evaluation.status} /> <span>Why?</span></summary>
          <p className="why-help">{statusHelp(evaluation.status)}</p>
          <WhyList evaluations={evaluation.evaluations} />
        </details>
      )}
      <div className="card-actions">
        {actions}
        {component.datasheetUrl && <a className="link-button" href={component.datasheetUrl} target="_blank" rel="noreferrer">Datasheet <ExternalLink size={13} /></a>}
      </div>
    </article>
  );
}

const DISTRIBUTORS: Array<{ name: string; url: (q: string) => string }> = [
  { name: "DigiKey", url: (q) => `https://www.digikey.com/en/products/result?keywords=${encodeURIComponent(q)}` },
  { name: "Mouser", url: (q) => `https://www.mouser.com/c/?q=${encodeURIComponent(q)}` },
  { name: "Octopart", url: (q) => `https://octopart.com/search?q=${encodeURIComponent(q)}` },
  { name: "LCSC", url: (q) => `https://www.lcsc.com/search?q=${encodeURIComponent(q)}` }
];

export function SearchLinks({ query, title = "Search distributors" }: { query: string; title?: string }) {
  return (
    <div className="search-links">
      <strong>{title}</strong>
      <span className="search-query">“{query}”</span>
      <div>
        {DISTRIBUTORS.map((d) => (
          <a key={d.name} href={d.url(query)} target="_blank" rel="noreferrer">{d.name} <ExternalLink size={12} /></a>
        ))}
      </div>
      <small>Opens the distributor's own search. Results are not checked by this app.</small>
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return (
    <div className={`notice notice-${tone}`}>
      {tone === "warn" ? <TriangleAlert size={17} /> : <Info size={17} />}
      <div>{children}</div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, intro, children }: { eyebrow: string; title: ReactNode; intro?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      {intro && <p className="page-intro">{intro}</p>}
      {children}
    </header>
  );
}
