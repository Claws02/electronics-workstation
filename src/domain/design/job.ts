import { architectureLabel } from "./architectures";
import type { Project } from "./projects";

/**
 * The job card's shared part: what a project carries so the workstation and the
 * design workshop can both edit it, and a merge that never drops either side's
 * work silently. Pure functions; the file format lives in ui/state/jobCard.ts.
 * The workshop has the same merge in Python; data/jobcard/cases.json tests both.
 */

/** The parts of a project both sides edit. */
export type JobCore = Pick<Project, "name" | "idea" | "architectureId" | "notes" | "shortlist" | "powerRails" | "decisions">;

/** One earlier card, kept as the common starting point for the next merge. */
export interface JobBase { cardId: string; savedAt: string; core: JobCore }

export type JobCheckStatus = "pass" | "test" | "fail";

/** What the design workshop worked out. Only the workshop writes it. */
export interface JobResults {
  title: string;
  verdict: string;
  reviewedAt: string;
  checks: Array<{ need: string; status: JobCheckStatus; result: string }>;
  parts: Array<{ slot: string; part: string; price?: string; note?: string }>;
  links: Array<{ label: string; url: string }>;
}

export interface JobMessage { id: string; at: string; by: "you" | "claude"; text: string }

export interface ProjectJob {
  /** Ids of every card this copy was saved to or opened from (newest last). */
  seen: string[];
  /** The last card received from the other side. */
  basedOn?: JobBase;
  results?: JobResults;
  messages: JobMessage[];
}

export const SEEN_LIMIT = 60;
export const MESSAGE_LIMIT = 100;

export const emptyJob = (): ProjectJob => ({ seen: [], messages: [] });

export function coreOf(p: JobCore): JobCore {
  const core: JobCore = { name: p.name, idea: p.idea, notes: p.notes, shortlist: p.shortlist, powerRails: p.powerRails, decisions: p.decisions };
  if (p.architectureId) core.architectureId = p.architectureId;
  return core;
}

/** Same text for the same value, whatever order its keys were written in. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (typeof v === "object" && v !== null) {
    return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "";
}

type Fields = Map<string, unknown>;
const GROUPS = ["notes", "powerRails", "decisions"] as const;

/** Every separately editable field, by path ("notes.mcu"). Blank text counts as not set. */
function fieldsOf(core: JobCore): Fields {
  const f: Fields = new Map();
  const put = (k: string, v: unknown) => { if (v !== undefined && v !== "") f.set(k, v); };
  put("name", core.name);
  put("idea", core.idea);
  put("architectureId", core.architectureId);
  for (const g of GROUPS) for (const [id, v] of Object.entries(core[g])) put(`${g}.${id}`, v);
  return f;
}

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);
const entryKey = (e: JobCore["shortlist"][number]) => `${e.subsystemId}|${e.componentId}`;

export interface FieldDiff { path: string; label: string; mine: string; theirs: string }
export interface MergeResult {
  core: JobCore;
  /** What the card changes here. */
  incoming: FieldDiff[];
  /** What was changed only here and stays. */
  kept: FieldDiff[];
  /** Changed on both sides: "mine" unless picked otherwise. */
  conflicts: FieldDiff[];
}

export function describeField(path: string, v: unknown): string {
  if (v === undefined) return "nothing";
  if (path.startsWith("decisions.")) return (v as { componentLabel?: string }).componentLabel ?? "a part";
  if (path.startsWith("powerRails.")) {
    const r = v as { railVolts?: number; loadAmps?: number };
    return `${r.railVolts ?? "?"} V at ${r.loadAmps ?? "?"} A`;
  }
  if (path === "architectureId") return architectureLabel(String(v));
  return String(v);
}

function labelOf(path: string, blockName: (id: string) => string): string {
  const dot = path.indexOf(".");
  if (dot < 0) return { name: "Name", idea: "Idea", architectureId: "Reference design" }[path] ?? path;
  const what = { notes: "Notes", powerRails: "Regulator sizing", decisions: "Chosen part", shortlist: "Shortlist" }[path.slice(0, dot)] ?? path;
  return `${what} · ${blockName(path.slice(dot + 1))}`;
}

/**
 * Three-way merge. With a common earlier card, a field only one side changed takes
 * that side's value; changed on both is a conflict. With no common card, any
 * difference is a conflict, except where one side has nothing.
 */
export function mergeCores(
  mine: JobCore, theirs: JobCore, base: JobCore | undefined,
  opts: { picks?: Record<string, "mine" | "theirs">; blockName?: (id: string) => string } = {}
): MergeResult {
  const blockName = opts.blockName ?? ((id) => id);
  const m = fieldsOf(mine), t = fieldsOf(theirs), b = base ? fieldsOf(base) : undefined;
  const out: Fields = new Map();
  const incoming: FieldDiff[] = [], kept: FieldDiff[] = [], conflicts: FieldDiff[] = [];
  for (const path of [...new Set([...m.keys(), ...t.keys()])].sort()) {
    const mv = m.get(path), tv = t.get(path);
    let value = mv;
    if (!same(mv, tv)) {
      const diff = { path, label: labelOf(path, blockName), mine: describeField(path, mv), theirs: describeField(path, tv) };
      const takeTheirs = b ? same(mv, b.get(path)) : mv === undefined;
      const takeMine = b ? same(tv, b.get(path)) : tv === undefined;
      if (takeTheirs) { value = tv; incoming.push(diff); }
      else if (takeMine) kept.push(diff);
      else { conflicts.push(diff); if (opts.picks?.[path] === "theirs") value = tv; }
    }
    if (value !== undefined) out.set(path, value);
  }

  const core: JobCore = { name: String(out.get("name") ?? mine.name), idea: String(out.get("idea") ?? ""), notes: {}, shortlist: [], powerRails: {}, decisions: {} };
  if (out.has("architectureId")) core.architectureId = String(out.get("architectureId"));
  for (const [path, v] of out) {
    const g = GROUPS.find((x) => path.startsWith(`${x}.`));
    if (g) (core[g] as Record<string, unknown>)[path.slice(g.length + 1)] = v;
  }

  // Shortlist: an entry on one side only was added there, or removed on the other.
  const mk = new Map(mine.shortlist.map((e) => [entryKey(e), e]));
  const tk = new Map(theirs.shortlist.map((e) => [entryKey(e), e]));
  const bk = new Set((base?.shortlist ?? []).map(entryKey));
  for (const [k, e] of new Map([...tk, ...mk])) {
    const inMine = mk.has(k), inTheirs = tk.has(k);
    const keep = (inMine && inTheirs) || !bk.has(k);
    if (keep) core.shortlist.push(e);
    if (inMine === inTheirs) continue;
    const diff = { path: `shortlist.${e.subsystemId}`, label: labelOf(`shortlist.${e.subsystemId}`, blockName), mine: inMine ? e.componentId : "not on it", theirs: inTheirs ? e.componentId : "not on it" };
    (keep === inMine ? kept : incoming).push(diff);
  }
  // A chosen part is always on its block's shortlist.
  for (const d of Object.values(core.decisions)) {
    if (!core.shortlist.some((e) => e.subsystemId === d.subsystemId && e.componentId === d.componentId)) {
      core.shortlist.push({ componentId: d.componentId, subsystemId: d.subsystemId, addedAt: d.decidedAt });
    }
  }
  core.shortlist.sort((x, y) => (entryKey(x) < entryKey(y) ? -1 : 1));
  return { core, incoming, kept, conflicts };
}

/** The newest earlier card that both copies have had, if any. */
export function commonBase(mine: Pick<ProjectJob, "seen" | "basedOn">, theirs: Pick<ProjectJob, "seen" | "basedOn">): JobBase | undefined {
  const found = [
    theirs.basedOn && mine.seen.includes(theirs.basedOn.cardId) ? theirs.basedOn : undefined,
    mine.basedOn && theirs.seen.includes(mine.basedOn.cardId) ? mine.basedOn : undefined
  ].filter((x): x is JobBase => x !== undefined);
  return found.sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0];
}

/** History after opening a card: both sides' ids, both sides' messages, the newer review. */
export function mergeJobs(mine: ProjectJob, theirs: ProjectJob, received: JobBase): ProjectJob {
  const messages = [...new Map([...mine.messages, ...theirs.messages].map((x) => [x.id, x])).values()]
    .sort((a, b) => a.at.localeCompare(b.at) || (a.id < b.id ? -1 : 1)).slice(-MESSAGE_LIMIT);
  const results = !mine.results || (theirs.results && theirs.results.reviewedAt > mine.results.reviewedAt) ? theirs.results : mine.results;
  const job: ProjectJob = { seen: [...new Set([...mine.seen, ...theirs.seen, received.cardId])].slice(-SEEN_LIMIT), basedOn: received, messages };
  if (results) job.results = results;
  return job;
}
