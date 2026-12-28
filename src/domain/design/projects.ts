import type { SelectionDecision } from "./decisions";
import type { ProjectJob } from "./job";
import type { PowerRailInputs } from "./powerRail";

/**
 * Design notebook: a project is a product idea plus the decisions made so far.
 * Pure functions only; persistence lives in the UI state layer.
 */

export interface ShortlistEntry {
  componentId: string;
  subsystemId: string;
  addedAt: string;
}

export interface Project {
  id: string;
  name: string;
  idea: string;
  architectureId?: string;
  /** Free-text notes per subsystem id. */
  notes: Record<string, string>;
  shortlist: ShortlistEntry[];
  /** Power-rail wizard inputs per subsystem id (subsystems sized by the wizard). */
  powerRails: Record<string, PowerRailInputs>;
  /** The part chosen per subsystem id, with a snapshot of why (see decisions.ts). */
  decisions: Record<string, SelectionDecision>;
  /** Job card history and the design workshop's results (see job.ts). Absent until a card is shared or opened. */
  job?: ProjectJob;
  createdAt: string;
  updatedAt: string;
}

export function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return c?.randomUUID ? c.randomUUID() : `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** A short project name from the first words of the idea. */
export function nameFromIdea(idea: string): string {
  const words = idea.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  if (!words.length) return "Untitled project";
  const name = words.slice(0, 6).join(" ");
  return (words.length > 6 ? `${name}…` : name).replace(/^./, (ch) => ch.toUpperCase());
}

export function createProject(idea: string, architectureId: string | undefined, now = new Date().toISOString(), id = newId()): Project {
  return { id, name: nameFromIdea(idea), idea: idea.trim(), architectureId, notes: {}, shortlist: [], powerRails: {}, decisions: {}, createdAt: now, updatedAt: now };
}

export function touch(project: Project, now = new Date().toISOString()): Project {
  return { ...project, updatedAt: now };
}

export function isShortlisted(project: Project, componentId: string, subsystemId: string): boolean {
  return project.shortlist.some((e) => e.componentId === componentId && e.subsystemId === subsystemId);
}

export function toggleShortlist(project: Project, componentId: string, subsystemId: string, now = new Date().toISOString()): Project {
  const removing = isShortlisted(project, componentId, subsystemId);
  const shortlist = removing
    ? project.shortlist.filter((e) => !(e.componentId === componentId && e.subsystemId === subsystemId))
    : [...project.shortlist, { componentId, subsystemId, addedAt: now }];
  // Removing the chosen part from the shortlist also withdraws the decision.
  const decisions = { ...project.decisions };
  if (removing && decisions[subsystemId]?.componentId === componentId) delete decisions[subsystemId];
  return { ...project, shortlist, decisions, updatedAt: now };
}

export function shortlistFor(project: Project, subsystemId: string): string[] {
  return project.shortlist.filter((e) => e.subsystemId === subsystemId).map((e) => e.componentId);
}
