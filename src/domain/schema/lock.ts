import type { CategorySchema, SchemaStatus } from "./types";
import { fingerprint } from "./fingerprint";

/**
 * Schema lock: one fingerprint per published id@version.
 *
 * Rule: a non-draft schema version is immutable. `planLockUpdate` refuses to
 * change the fingerprint of an active/deprecated version; you must add a new
 * version instead. Draft fingerprints are refreshed freely.
 */

export interface LockEntry {
  fingerprint: string;
  status: SchemaStatus;
}

export type SchemaLock = Record<string, LockEntry>;

export const lockKey = (s: CategorySchema) => `${s.id}@${s.version}`;

export function buildLock(schemas: readonly CategorySchema[]): SchemaLock {
  const lock: SchemaLock = {};
  for (const s of [...schemas].sort((a, b) => lockKey(a).localeCompare(lockKey(b)))) {
    lock[lockKey(s)] = { fingerprint: fingerprint(s), status: s.status };
  }
  return lock;
}

export interface LockViolation {
  key: string;
  reason: "published_schema_modified" | "published_schema_removed";
  message: string;
}

/** Compares the committed lock with the current schemas and lists immutability violations. */
export function findLockViolations(previous: SchemaLock, schemas: readonly CategorySchema[]): LockViolation[] {
  const current = buildLock(schemas);
  const violations: LockViolation[] = [];
  for (const [key, entry] of Object.entries(previous)) {
    if (entry.status === "draft") continue;
    const now = current[key];
    if (!now) {
      violations.push({ key, reason: "published_schema_removed", message: `${key} was published (${entry.status}) and must not be removed.` });
    } else if (now.fingerprint !== entry.fingerprint) {
      violations.push({
        key,
        reason: "published_schema_modified",
        message: `${key} was published (${entry.status}) and its content changed. Add a new version instead of editing it.`
      });
    }
  }
  return violations;
}
