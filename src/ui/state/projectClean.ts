import { coreOf, MESSAGE_LIMIT, SEEN_LIMIT, type JobCheckStatus, type JobCore, type JobMessage, type JobResults, type ProjectJob } from "../../domain/design/job";
import type { PowerRailInputs } from "../../domain/design/powerRail";
import type { Project } from "../../domain/design/projects";
import type { Requirement } from "../../domain/types";

/**
 * What a project must look like before the app uses it. Shared by saved state,
 * backups and job cards. Saved state keeps what it can; a job card can come from
 * outside this device, so cleanCore also checks inside each entry.
 */

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const str = (v: unknown): v is string => typeof v === "string";
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function isProject(v: unknown): v is Project {
  return isRecord(v) && typeof v.id === "string" && typeof v.name === "string" && typeof v.idea === "string" && Array.isArray(v.shortlist);
}

export function isRequirement(v: unknown): v is Requirement {
  const num = (x: unknown) => x === undefined || (typeof x === "number" && Number.isFinite(x));
  return isRecord(v) && typeof v.paramKey === "string" && typeof v.required === "boolean" && typeof v.weight === "number" &&
    num(v.value) && num(v.min) && num(v.max) && (v.options === undefined || Array.isArray(v.options));
}

function isDecision(v: unknown): boolean {
  return isRecord(v) && typeof v.id === "string" && typeof v.subsystemId === "string" && typeof v.componentId === "string" &&
    typeof v.componentLabel === "string" && typeof v.verdict === "string" && typeof v.decidedAt === "string" &&
    Array.isArray(v.requirements) && Array.isArray(v.checks);
}

/** Keep only well-formed decisions, keyed by their own building block. */
export function cleanDecisions(raw: unknown): Project["decisions"] {
  if (!isRecord(raw)) return {};
  const out: Project["decisions"] = {};
  for (const d of Object.values(raw)) if (isDecision(d)) out[(d as Project["decisions"][string]).subsystemId] = d as Project["decisions"][string];
  return out;
}

const SOURCES = ["battery", "usb", "usb_pd", "dc_supply"];

function isRail(v: unknown): v is PowerRailInputs {
  return isRecord(v) && isRecord(v.source) && SOURCES.includes(String(v.source.kind)) && finite(v.railVolts) && finite(v.loadAmps);
}

const STATUSES: readonly JobCheckStatus[] = ["pass", "test", "fail"];
const VERDICTS = ["qualified", "conditional", "disqualified", "insufficient-data"];

/** The fields a job card shares, checked entry by entry; undefined when it isn't a project. */
export function cleanCore(v: unknown): JobCore | undefined {
  if (!isRecord(v)) return undefined;
  const candidate: unknown = { ...v, id: "card" };
  if (!isProject(candidate)) return undefined;
  const entries = (x: unknown) => Object.entries(isRecord(x) ? x : {});
  const decisions = Object.entries(cleanDecisions(v.decisions)).filter(([, d]) => VERDICTS.includes(d.verdict)).map(([k, d]) => [k, {
    ...d, note: str(d.note) ? d.note : "", requirements: d.requirements.filter(isRequirement),
    checks: d.checks.filter((c) => isRecord(c) && str(c.paramKey) && str(c.label) && str(c.status) && str(c.explanation))
  }]);
  return coreOf({
    name: candidate.name, idea: candidate.idea, architectureId: str(v.architectureId) ? v.architectureId : undefined,
    notes: Object.fromEntries(entries(v.notes).filter(([, x]) => str(x))) as Record<string, string>,
    powerRails: Object.fromEntries(entries(v.powerRails).filter(([, x]) => isRail(x))) as Project["powerRails"],
    shortlist: candidate.shortlist.filter((e) => isRecord(e) && str(e.componentId) && str(e.subsystemId) && str(e.addedAt)),
    decisions: Object.fromEntries(decisions) as Project["decisions"]
  });
}

function httpsUrl(v: unknown): string | undefined {
  if (!str(v)) return undefined;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : undefined;
  } catch {
    return undefined;
  }
}

function cleanResults(v: unknown): JobResults | undefined {
  if (!isRecord(v) || !str(v.title) || !str(v.verdict) || !str(v.reviewedAt)) return undefined;
  return {
    title: v.title, verdict: v.verdict, reviewedAt: v.reviewedAt,
    checks: list(v.checks).filter(isRecord).filter((c) => str(c.need) && STATUSES.includes(c.status as JobCheckStatus))
      .map((c) => ({ need: String(c.need), status: c.status as JobCheckStatus, result: str(c.result) ? c.result : "" })),
    parts: list(v.parts).filter(isRecord).filter((p) => str(p.slot) && str(p.part))
      .map((p) => ({ slot: String(p.slot), part: String(p.part), ...(str(p.price) ? { price: p.price } : {}), ...(str(p.note) ? { note: p.note } : {}) })),
    links: list(v.links).filter(isRecord).flatMap((l) => {
      const url = httpsUrl(l.url);
      return url && str(l.label) ? [{ label: l.label, url }] : [];
    })
  };
}

/** A project's job card history and results; undefined when there is none. */
export function cleanJob(v: unknown): ProjectJob | undefined {
  if (!isRecord(v)) return undefined;
  const job: ProjectJob = {
    seen: list(v.seen).filter(str).slice(-SEEN_LIMIT),
    messages: list(v.messages).filter(isRecord).filter((x) => str(x.id) && str(x.at) && str(x.text) && (x.by === "you" || x.by === "claude"))
      .map((x) => ({ id: String(x.id), at: String(x.at), by: x.by as JobMessage["by"], text: String(x.text) })).slice(-MESSAGE_LIMIT)
  };
  const b = v.basedOn;
  if (isRecord(b) && str(b.cardId) && str(b.savedAt)) {
    const core = cleanCore(b.core);
    if (core) job.basedOn = { cardId: b.cardId, savedAt: b.savedAt, core };
  }
  const results = cleanResults(v.results);
  if (results) job.results = results;
  return job;
}
