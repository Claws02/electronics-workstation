import type { Project } from "../../domain/design/projects";
import type { ComponentRequirement } from "../../domain/types";

/**
 * On-device persistence (localStorage). Versioned so a future format change can
 * migrate instead of silently discarding the user's projects.
 */
export const STORAGE_KEY = "ciw:state";
export const STATE_VERSION = 1;

export interface PersistedState {
  version: typeof STATE_VERSION;
  projects: Project[];
  compareIds: string[];
  /** User edits to per-category starter requirements. */
  categoryRequirements: Record<string, ComponentRequirement[]>;
}

export const emptyState = (): PersistedState => ({ version: STATE_VERSION, projects: [], compareIds: [], categoryRequirements: {} });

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

export function parsePersisted(raw: string | null): LoadResult {
  if (raw === null) return { state: emptyState() };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { state: emptyState(), notice: "Saved data was unreadable, so the app started fresh. A backup copy was kept on this device.", corruptRaw: raw };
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
    projects: projects.map((p) => ({ ...p, notes: isRecord(p.notes) ? p.notes : {}, powerRails: isRecord(p.powerRails) ? p.powerRails : {} })),
    compareIds: Array.isArray(data.compareIds) ? data.compareIds.filter((x): x is string => typeof x === "string") : [],
    categoryRequirements: isRecord(data.categoryRequirements) ? (data.categoryRequirements as PersistedState["categoryRequirements"]) : {}
  };
  return dropped > 0
    ? { state, notice: `${dropped} saved project(s) were damaged and could not be loaded. A backup copy was kept on this device.`, corruptRaw: raw }
    : { state };
}
