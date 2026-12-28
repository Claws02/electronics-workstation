import { CONTRACT_VERSION } from "../../domain/contracts/rows";
import { buildCatalog } from "../../data/catalog";
import { parsePersisted, STATE_VERSION, type PersistedState } from "./persist";

/**
 * One-file backup of everything this device stores, so work can move between a
 * phone and a computer (and, in Phase 2, into the server). Import runs the same
 * validation as loading saved state: a backup can never smuggle in data the app
 * would refuse.
 */

export const APP_VERSION = "0.6.0";
export const BACKUP_FORMAT = "ciw-backup";
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  contractVersion: string;
  appVersion: string;
  exportedAt: string;
  data: Omit<PersistedState, "version">;
}

export function makeBackup(state: PersistedState, now = new Date().toISOString()): BackupFile {
  const { version: _v, ...data } = state;
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, contractVersion: CONTRACT_VERSION, appVersion: APP_VERSION, exportedAt: now, data };
}

export function backupFileName(now = new Date()): string {
  const d = now.toISOString().slice(0, 10);
  return `circuit-workstation-backup-${d}.json`;
}

export interface BackupCounts { projects: number; userParts: number; requirementSets: number; compareIds: number; decisions: number }

export function countsOf(state: Omit<PersistedState, "version">): BackupCounts {
  return {
    projects: state.projects.length,
    userParts: state.userParts.length,
    requirementSets: Object.keys(state.categoryRequirements).length,
    compareIds: state.compareIds.length,
    decisions: state.projects.reduce((n, p) => n + Object.keys(p.decisions ?? {}).length, 0)
  };
}

export type ParsedBackup =
  | { ok: true; backup: BackupFile; counts: BackupCounts; warnings: string[] }
  | { ok: false; error: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file isn't a backup from this app (it isn't readable JSON)." };
  }
  if (!isRecord(raw) || raw.format !== BACKUP_FORMAT) return { ok: false, error: "This file isn't a backup from this app." };
  if (raw.version !== BACKUP_VERSION) return { ok: false, error: `This backup uses format version ${String(raw.version)}, which this version of the app can't read. Update the app and try again.` };
  if (!isRecord(raw.data)) return { ok: false, error: "This backup has no data in it." };
  const contractMajor = String(raw.contractVersion ?? "").split(".")[0];
  if (contractMajor !== CONTRACT_VERSION.split(".")[0]) return { ok: false, error: `This backup was made with data contract ${String(raw.contractVersion)}; this app reads ${CONTRACT_VERSION}.` };

  const loaded = parsePersisted(JSON.stringify({ ...raw.data, version: STATE_VERSION }));
  const warnings: string[] = [];
  if (loaded.notice) warnings.push(loaded.notice.replace(/ A backup copy was kept on this device\./, ""));
  const given = (k: string) => (Array.isArray((raw.data as Record<string, unknown>)[k]) ? ((raw.data as Record<string, unknown>)[k] as unknown[]).length : 0);
  const droppedParts = given("userParts") - loaded.state.userParts.length;
  if (droppedParts > 0) warnings.push(`${droppedParts} entered part(s) were damaged and will be skipped.`);
  const invalid = buildCatalog(loaded.state.userParts).invalid;
  if (invalid.length > 0) warnings.push(`${invalid.length} entered part(s) no longer pass the checks; they will be kept but hidden: ${invalid.map((i) => i.input.manufacturerPartNumber).join(", ")}.`);

  const { version: _v, ...data } = loaded.state;
  const backup: BackupFile = {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, contractVersion: String(raw.contractVersion),
    appVersion: typeof raw.appVersion === "string" ? raw.appVersion : "unknown",
    exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "", data
  };
  return { ok: true, backup, counts: countsOf(data), warnings };
}

export interface MergeReport { added: BackupCounts; updated: { projects: number; userParts: number }; keptLocal: { projects: number; userParts: number; requirementSets: number } }

const zero = (): BackupCounts => ({ projects: 0, userParts: 0, requirementSets: 0, compareIds: 0, decisions: 0 });

export function mergeById<T extends { id: string; updatedAt: string }>(local: T[], incoming: T[]): { list: T[]; added: number; updated: number; kept: number } {
  const byId = new Map(local.map((x) => [x.id, x]));
  let added = 0, updated = 0, kept = 0;
  for (const inc of incoming) {
    const mine = byId.get(inc.id);
    if (!mine) { byId.set(inc.id, inc); added++; }
    else if (inc.updatedAt > mine.updatedAt) { byId.set(inc.id, inc); updated++; }
    else kept++;
  }
  return { list: [...byId.values()], added, updated, kept };
}

/**
 * merge: add what's new; for the same project or part, the most recently changed
 * copy wins; this device's requirement edits are kept, missing categories added.
 * replace: this device's data becomes exactly the backup's.
 */
export function applyBackup(state: PersistedState, backup: BackupFile, mode: "merge" | "replace"): { state: PersistedState; report: MergeReport } {
  const inc = backup.data;
  if (mode === "replace") {
    return { state: { version: STATE_VERSION, ...inc }, report: { added: countsOf(inc), updated: { projects: 0, userParts: 0 }, keptLocal: { projects: 0, userParts: 0, requirementSets: 0 } } };
  }
  const projects = mergeById(state.projects, inc.projects);
  const parts = mergeById(state.userParts, inc.userParts);
  const categoryRequirements = { ...state.categoryRequirements };
  let reqAdded = 0, reqKept = 0;
  for (const [k, list] of Object.entries(inc.categoryRequirements)) {
    if (k in categoryRequirements) reqKept++;
    else { categoryRequirements[k] = list; reqAdded++; }
  }
  const compareIds = [...new Set([...state.compareIds, ...inc.compareIds])];
  const intake = { ...inc.intake, ...state.intake }; // this device's answers win, like its requirement edits
  const added = { ...zero(), projects: projects.added, userParts: parts.added, requirementSets: reqAdded, compareIds: compareIds.length - state.compareIds.length };
  return {
    state: { version: STATE_VERSION, projects: projects.list, userParts: parts.list, categoryRequirements, compareIds, intake, viewLevel: state.viewLevel },
    report: { added, updated: { projects: projects.updated, userParts: parts.updated }, keptLocal: { projects: projects.kept, userParts: parts.kept, requirementSets: reqKept } }
  };
}
