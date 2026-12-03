import type { CategorySchema, ParameterDefinition, SchemaIssue } from "./types";
import { validateCategorySchema } from "./validate";

/**
 * In-memory category schema registry.
 *
 * Holds every version of every category so that old component records and saved
 * decisions stay reproducible against the schema version they were made with.
 * Construction fails if any schema has validation errors; a registry that
 * exists is a registry whose schemas are structurally sound.
 */

export interface SchemaRegistry {
  /** Every registered schema version, sorted by id then version. */
  all(): readonly CategorySchema[];
  /** The latest version of each category (see `latest`). */
  categories(): readonly CategorySchema[];
  ids(): readonly string[];
  versions(id: string): readonly CategorySchema[];
  /** Highest non-deprecated version; falls back to the highest version if all are deprecated. */
  latest(id: string): CategorySchema | undefined;
  get(id: string, version: string): CategorySchema | undefined;
  parameter(id: string, key: string, version?: string): ParameterDefinition | undefined;
  /** Map a legacy free-text category name (e.g. "Buck regulator") to its schema. Case-insensitive. */
  resolveLegacyCategory(name: string): CategorySchema | undefined;
  /** Validation warnings collected at construction (errors prevent construction). */
  warnings(): readonly SchemaIssue[];
}

export class SchemaRegistryError extends Error {
  readonly issues: readonly SchemaIssue[];
  constructor(issues: readonly SchemaIssue[]) {
    const errors = issues.filter((i) => i.severity === "error");
    super(
      `Schema registry rejected ${errors.length} error(s):\n` +
        errors.map((i) => `  [${i.code}] ${i.path}: ${i.message}`).join("\n")
    );
    this.name = "SchemaRegistryError";
    this.issues = issues;
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

export function createSchemaRegistry(schemas: readonly CategorySchema[]): SchemaRegistry {
  const issues: SchemaIssue[] = schemas.flatMap((s) => validateCategorySchema(s));

  // Registry-level checks.
  const seenVersions = new Set<string>();
  const aliasOwner = new Map<string, string>();
  const familyById = new Map<string, string>();
  for (const s of schemas) {
    const ref = `${s.id}@${s.version}`;
    if (seenVersions.has(ref)) {
      issues.push({ severity: "error", code: "duplicate_schema_version", path: ref, message: `${ref} is registered more than once.` });
    }
    seenVersions.add(ref);

    const family = familyById.get(s.id);
    if (family !== undefined && family !== s.family) {
      issues.push({ severity: "error", code: "family_changed", path: ref, message: `Category '${s.id}' changes family between versions (${family} -> ${s.family}).` });
    }
    familyById.set(s.id, s.family);

    for (const alias of s.legacyCategoryAliases ?? []) {
      const norm = alias.trim().toLowerCase();
      const owner = aliasOwner.get(norm);
      if (owner !== undefined && owner !== s.id) {
        issues.push({ severity: "error", code: "alias_conflict", path: ref, message: `Legacy alias '${alias}' is claimed by both '${owner}' and '${s.id}'.` });
      }
      aliasOwner.set(norm, s.id);
    }
  }

  if (issues.some((i) => i.severity === "error")) throw new SchemaRegistryError(issues);

  const sorted = [...schemas]
    .map((s) => deepFreeze(s))
    .sort((a, b) => (a.id === b.id ? compareSemver(a.version, b.version) : a.id < b.id ? -1 : 1));

  const byId = new Map<string, CategorySchema[]>();
  for (const s of sorted) byId.set(s.id, [...(byId.get(s.id) ?? []), s]);

  const latest = (id: string): CategorySchema | undefined => {
    const versions = byId.get(id);
    if (!versions?.length) return undefined;
    const live = versions.filter((v) => v.status !== "deprecated");
    return (live.length ? live : versions)[(live.length ? live : versions).length - 1];
  };

  const warnings = issues.filter((i) => i.severity === "warning");

  return {
    all: () => sorted,
    categories: () => [...byId.keys()].map((id) => latest(id)!),
    ids: () => [...byId.keys()],
    versions: (id) => byId.get(id) ?? [],
    latest,
    get: (id, version) => byId.get(id)?.find((s) => s.version === version),
    parameter: (id, key, version) => {
      const schema = version ? byId.get(id)?.find((s) => s.version === version) : latest(id);
      return schema?.parameters.find((p) => p.key === key);
    },
    resolveLegacyCategory: (name) => {
      const owner = aliasOwner.get(name.trim().toLowerCase());
      return owner ? latest(owner) : undefined;
    },
    warnings: () => warnings
  };
}
