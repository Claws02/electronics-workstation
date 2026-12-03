import type { ReactNode } from "react";
import { CircleCheck, CircleDashed, CircleMinus, CircleX, ExternalLink, Info, TriangleAlert } from "lucide-react";
import { schemaRegistry } from "../../domain/schema";
import { completeness, summarizeSpec } from "../../domain/specs";
import type { CandidateEvaluation, CheckStatus, ComponentRecord, DataConfidence, RequirementEvaluation } from "../../domain/types";
import { isUserPart } from "../../domain/userParts";

/** Plain-language source confidence. */
export const CONFIDENCE_LABEL: Record<DataConfidence, string> = {
  "manufacturer-verified": "verified (manufacturer)",
  "distributor-listed": "distributor listing",
  community: "community",
  inferred: "inferred",
  "user-entered": "entered by you",
  unverified: "sample, unverified"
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

export function PartCard({ component, evaluation, actions }: { component: ComponentRecord; evaluation?: CandidateEvaluation; actions?: ReactNode }) {
  const schema = schemaOf(component);
  const pct = schema ? completeness(component, schema) : 0;
  const rows = (schema?.parameters ?? []).filter((p) => component.specifications[p.key]?.length);
  return (
    <article className="part-card">
      <header>
        <div>
          <h3>{component.name}</h3>
          <p>{component.manufacturer} · {component.manufacturerPartNumber}</p>
        </div>
        {isUserPart(component)
          ? <span className="unknown-pill user-pill" title="You entered these values from the datasheet.">Entered by you</span>
          : <span className="unknown-pill" title="Illustrative sample record. Values are unverified.">Sample data</span>}
      </header>
      <dl className="spec-grid">
        {rows.map((p) => (
          <div key={p.key}><dt>{p.label}</dt><dd>{summarizeSpec(p, component.specifications[p.key])}</dd></div>
        ))}
      </dl>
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
