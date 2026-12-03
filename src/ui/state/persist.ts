import type { Project } from "../../domain/design/projects";
import type { DisclosureLevel as DetailLevel } from "../../domain/schema/types";
import type { Requirement } from "../../domain/types";
import type { UserPartInput } from "../../domain/userParts";

/**
 * On-device persistence (localStorage). Versioned so a future format change can
 * migrate instead of silently discarding the user's projects.
 */
export const STORAGE_KEY = "ciw:state";
export const STATE_VERSION = 2;

export interface PersistedState {
  version: typeof STATE_VERSION;
  projects: Project[];
  compareIds: string[];
  /** User edits to per-category requirements (schema keys, canonical values). */
  categoryRequirements: Record<string, Requirement[]>;
  /** Parts entered from datasheets, stored as typed text and re-validated on load. */
  userParts: UserPartInput[];
  /** Answers to "What does this part need to do?", per category (added in 0.6.0; optional in older saves). */
  intake: Record<string, SavedIntake>;
  /** How much detail parts and requirement pickers show. */
  viewLevel: DetailLevel;
}

export interface SavedIntake {
  presetId: string;
  answers: Record<string, number | string>;
}

export const DEFAULT_VIEW_LEVEL: DetailLevel = "engineering";

export const emptyState = (): PersistedState => ({ version: STATE_VERSION, projects: [], compareIds: [], categoryRequirements: {}, userParts: [], intake: {}, viewLevel: DEFAULT_VIEW_LEVEL });

export interface LoadResult {
  state: PersistedState;
  /** Shown to the user when saved data could not be used as-is. */
  notice?: string;
  /** Raw text to keep aside when it could not be parsed, so nothing is lost. */
  corruptRaw?: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function isProject(v: unknown): v is Project {
  return isRecord(v) && typeof v.id === "string" && typeof v.name === "string" && typeof v.idea === "string" && Array.isArray(v.shortlist);
}

function isRequirement(v: unknown): v is Requirement {
  const num = (x: unknown) => x === undefined || (typeof x === "number" && Number.isFinite(x));
  return isRecord(v) && typeof v.paramKey === "string" && typeof v.required === "boolean" && typeof v.weight === "number" &&
    num(v.value) && num(v.min) && num(v.max) && (v.options === undefined || Array.isArray(v.options));
}

function isUserPartInput(v: unknown): v is UserPartInput {
  return isRecord(v) && typeof v.id === "string" && typeof v.categoryId === "string" && typeof v.manufacturer === "string" &&
    typeof v.manufacturerPartNumber === "string" && typeof v.datasheetUrl === "string" && isRecord(v.specs);
}

function isDecision(v: unknown): boolean {
  return isRecord(v) && typeof v.id === "string" && typeof v.subsystemId === "string" && typeof v.componentId === "string" &&
    typeof v.componentLabel === "string" && typeof v.verdict === "string" && typeof v.decidedAt === "string" &&
    Array.isArray(v.requirements) && Array.isArray(v.checks);
}

/** Keep only well-formed decisions, keyed by their own building block. */
function cleanDecisions(raw: unknown): Project["decisions"] {
  if (!isRecord(raw)) return {};
  const out: Project["decisions"] = {};
  for (const d of Object.values(raw)) if (isDecision(d)) out[(d as Project["decisions"][string]).subsystemId] = d as Project["decisions"][string];
  return out;
}

function cleanIntake(raw: unknown): Record<string, SavedIntake> {
  if (!isRecord(raw)) return {};
  const out: Record<string, SavedIntake> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!isRecord(v) || typeof v.presetId !== "string" || !isRecord(v.answers)) continue;
    const answers: Record<string, number | string> = {};
    for (const [ak, av] of Object.entries(v.answers)) if ((typeof av === "number" && Number.isFinite(av)) || typeof av === "string") answers[ak] = av;
    out[k] = { presetId: v.presetId, answers };
  }
  return out;
}

const LEVELS: readonly DetailLevel[] = ["simple", "engineering", "expert"];

function cleanRequirements(raw: Record<string, unknown>): Record<string, Requirement[]> {
  const out: Record<string, Requirement[]> = {};
  for (const [k, list] of Object.entries(raw)) if (Array.isArray(list)) out[k] = list.filter(isRequirement);
  return out;
}

/** Shared validation for saved state and imported backups (same rules both ways). */
export function parsePersisted(raw: string | null): LoadResult {
  if (raw === null) return { state: emptyState() };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { state: emptyState(), notice: "Saved data was unreadable, so the app started fresh. A backup copy was kept on this device.", corruptRaw: raw };
  }
  // v1 → v2: requirements moved to schema keys and canonical units. Projects carry over;
  // old per-category requirement edits cannot be mapped reliably, so they reset.
  let migratedNotice: string | undefined;
  if (isRecord(data) && data.version === 1) {
    const hadEdits = isRecord(data.categoryRequirements) && Object.keys(data.categoryRequirements).length > 0;
    data = { ...data, version: STATE_VERSION, categoryRequirements: {} };
    if (hadEdits) migratedNotice = "Part requirements now understand units, so your edited requirements were reset to the defaults. Your projects are unchanged.";
  }
  if (!isRecord(data) || data.version !== STATE_VERSION) {
    return {
      state: emptyState(),
      notice: "Saved data is from an unknown version, so the app started fresh. A backup copy was kept on this device.",
      corruptRaw: raw
    };
  }
  const projects = Array.isArray(data.projects) ? data.projects.filter(isProject) : [];
  const dropped = Array.isArray(data.projects) ? data.projects.length - projects.length : 0;
  const state: PersistedState = {
    version: STATE_VERSION,
    projects: projects.map((p) => ({ ...p, notes: isRecord(p.notes) ? p.notes : {}, powerRails: isRecord(p.powerRails) ? p.powerRails : {}, decisions: cleanDecisions(p.decisions) })),
    compareIds: Array.isArray(data.compareIds) ? data.compareIds.filter((x): x is string => typeof x === "string") : [],
    categoryRequirements: isRecord(data.categoryRequirements) ? cleanRequirements(data.categoryRequirements) : {},
    userParts: Array.isArray(data.userParts) ? data.userParts.filter(isUserPartInput) : [],
    intake: cleanIntake(data.intake),
    viewLevel: LEVELS.includes(data.viewLevel as DetailLevel) ? (data.viewLevel as DetailLevel) : DEFAULT_VIEW_LEVEL
  };
  return dropped > 0
    ? { state, notice: `${dropped} saved project(s) were damaged and could not be loaded. A backup copy was kept on this device.`, corruptRaw: raw }
    : { state, notice: migratedNotice };
}
