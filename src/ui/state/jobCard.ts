import { architectureLabel, getArchitecture } from "../../domain/design/architectures";
import { commonBase, coreOf, emptyJob, mergeCores, mergeJobs, SEEN_LIMIT, type JobBase, type JobCore, type JobMessage, type MergeResult, type ProjectJob } from "../../domain/design/job";
import { newId, type Project } from "../../domain/design/projects";
import type { Requirement } from "../../domain/types";
import type { UserPartInput } from "../../domain/userParts";
import { APP_VERSION, mergeById } from "./backup";
import { hasCode, decodeCard, encodeCard, MAX_CARD_BYTES } from "./jobCardCode";
import { parsePersisted, STATE_VERSION, type PersistedState } from "./persist";
import { cleanCore, cleanJob, isRecord, list, str } from "./projectClean";

/**
 * The job card: one project in one file that the workstation and the CLAW design
 * workshop both read and write (docs/JOB_CARD.md). Opening a card runs the same
 * validation as saved state, and nothing changes until the preview is accepted.
 */
export const JOB_FORMAT = "claw-job";
export const JOB_VERSION = 1;

export interface JobCard {
  format: typeof JOB_FORMAT;
  version: typeof JOB_VERSION;
  cardId: string;
  savedAt: string;
  savedBy: "workstation" | "workshop";
  appVersion?: string;
  projectId: string;
  createdAt: string;
  core: JobCore;
  job: ProjectJob;
  /** Parts typed in from datasheets that this project uses. */
  userParts: UserPartInput[];
  /** Edited requirement sets for the categories this project uses. */
  requirements: Record<string, Requirement[]>;
}

export function makeCard(state: PersistedState, project: Project, now = new Date().toISOString(), cardId = newId()): JobCard {
  const job = project.job ?? emptyJob();
  const used = new Set([...project.shortlist.map((e) => e.componentId), ...Object.values(project.decisions).map((d) => d.componentId)]);
  const categories = new Set((getArchitecture(project.architectureId)?.subsystems ?? []).map((s) => s.categoryId).filter((c) => c !== undefined));
  return {
    format: JOB_FORMAT, version: JOB_VERSION, cardId, savedAt: now, savedBy: "workstation", appVersion: APP_VERSION,
    projectId: project.id, createdAt: project.createdAt, core: coreOf(project), job,
    userParts: state.userParts.filter((p) => used.has(p.id)),
    requirements: Object.fromEntries(Object.entries(state.categoryRequirements).filter(([k]) => categories.has(k)))
  };
}

/** Remember that this copy went out, so a card that comes back can be merged against it. */
export function markShared(project: Project, cardId: string): Project {
  const job = project.job ?? emptyJob();
  return { ...project, job: { ...job, seen: [...job.seen, cardId].slice(-SEEN_LIMIT) } };
}

export function addMessage(project: Project, text: string, now = new Date().toISOString(), id = newId()): Project {
  const job = project.job ?? emptyJob();
  const message: JobMessage = { id, at: now, by: "you", text: text.trim() };
  return { ...project, job: { ...job, messages: [...job.messages, message] } };
}

export function cardFileName(card: JobCard): string {
  const slug = card.core.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
  return `job-${slug || "card"}.json`;
}

/** What lands in the chat when a card is copied: a line to read, then the card. */
export async function cardText(card: JobCard): Promise<string> {
  const chosen = Object.keys(card.core.decisions).length;
  return `Job card: ${card.core.name} (${chosen} part${chosen === 1 ? "" : "s"} chosen)\n${await encodeCard(JSON.stringify(card))}`;
}

// ---- reading ----

export type ParsedCard = { ok: true; card: JobCard; warnings: string[] } | { ok: false; error: string };

export function parseCard(json: string): ParsedCard {
  let raw: unknown;
  try {
    raw = json.length > MAX_CARD_BYTES ? undefined : JSON.parse(json);
  } catch {
    raw = undefined;
  }
  if (!isRecord(raw) || raw.format !== JOB_FORMAT) {
    return { ok: false, error: isRecord(raw) && raw.format === "ciw-backup" ? "This is a full backup, not a job card. Import it on the Your data page." : "This isn't a job card." };
  }
  if (raw.version !== JOB_VERSION) return { ok: false, error: `This job card uses format version ${String(raw.version)}, which this version of the app can't read. Refresh the app and try again.` };
  const core = cleanCore(raw.core);
  if (!core || !str(raw.cardId) || !str(raw.savedAt) || !str(raw.projectId) || !raw.projectId) return { ok: false, error: "This job card is missing its project, so it can't be opened." };

  const { state } = parsePersisted(JSON.stringify({ version: STATE_VERSION, userParts: raw.userParts, categoryRequirements: raw.requirements }));
  const warnings: string[] = [];
  const lost = Object.keys(isRecord(raw.core) && isRecord(raw.core.decisions) ? raw.core.decisions : {}).length - Object.keys(core.decisions).length;
  if (lost > 0) warnings.push(`${lost} chosen part(s) were damaged and will be skipped.`);
  if (list(raw.userParts).length > state.userParts.length) warnings.push(`${list(raw.userParts).length - state.userParts.length} entered part(s) were damaged and will be skipped.`);
  if (core.architectureId && !getArchitecture(core.architectureId)) warnings.push(`This version of the app doesn't have the reference design “${architectureLabel(core.architectureId)}”.`);
  return {
    ok: true, warnings,
    card: {
      format: JOB_FORMAT, version: JOB_VERSION, cardId: raw.cardId, savedAt: raw.savedAt, savedBy: raw.savedBy === "workshop" ? "workshop" : "workstation",
      appVersion: str(raw.appVersion) ? raw.appVersion : undefined, projectId: raw.projectId, createdAt: str(raw.createdAt) ? raw.createdAt : raw.savedAt,
      core, job: cleanJob(raw.job) ?? emptyJob(), userParts: state.userParts, requirements: state.categoryRequirements
    }
  };
}

/** Accepts a card's file, its one-line code, a link, or a chat message that holds one. */
export async function readCard(text: string): Promise<ParsedCard> {
  if (!hasCode(text)) return text.trim().startsWith("{") ? parseCard(text) : { ok: false, error: "There's no job card in that text." };
  const decoded = await decodeCard(text);
  return decoded.ok ? parseCard(decoded.json) : decoded;
}

// ---- opening ----

export interface OpenPreview {
  existing?: Project;
  merge: MergeResult;
  newMessages: JobMessage[];
  newResults: boolean;
  /** Nothing in the card is new here. */
  upToDate: boolean;
  /** No earlier card in common, so differences can't be told apart from edits. */
  noHistory: boolean;
}

export type Picks = Record<string, "mine" | "theirs">;

export function previewCard(state: PersistedState, card: JobCard, picks: Picks = {}): OpenPreview {
  const existing = state.projects.find((p) => p.id === card.projectId);
  const mine = existing?.job ?? emptyJob();
  const arch = getArchitecture(card.core.architectureId) ?? getArchitecture(existing?.architectureId);
  const base = existing ? commonBase(mine, card.job) : undefined;
  const merge = existing
    ? mergeCores(existing, card.core, base?.core, { picks, blockName: (id) => arch?.subsystems.find((s) => s.id === id)?.name ?? id })
    : { core: card.core, incoming: [], kept: [], conflicts: [] };
  const newMessages = card.job.messages.filter((m) => !mine.messages.some((x) => x.id === m.id));
  const newResults = card.job.results !== undefined && card.job.results.reviewedAt > (mine.results?.reviewedAt ?? "");
  return {
    existing, merge, newMessages, newResults, noHistory: existing !== undefined && base === undefined,
    upToDate: existing !== undefined && !merge.incoming.length && !merge.conflicts.length && !newMessages.length && !newResults
  };
}

/** Same project, parts and history rules for a new card and one that's already here. */
export function openCard(state: PersistedState, card: JobCard, picks: Picks = {}, now = new Date().toISOString()): PersistedState {
  const { existing, merge } = previewCard(state, card, picks);
  const received: JobBase = { cardId: card.cardId, savedAt: card.savedAt, core: card.core };
  const project: Project = {
    id: card.projectId, createdAt: existing?.createdAt ?? card.createdAt, updatedAt: now,
    ...merge.core, job: mergeJobs(existing?.job ?? emptyJob(), card.job, received)
  };
  return {
    ...state,
    projects: existing ? state.projects.map((p) => (p.id === project.id ? project : p)) : [...state.projects, project],
    userParts: mergeById(state.userParts, card.userParts).list,
    categoryRequirements: { ...card.requirements, ...state.categoryRequirements }
  };
}
