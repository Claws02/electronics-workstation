import { JSONB_COLUMNS } from "./rows";

/**
 * Builds a parameterised INSERT for a contract row. Used by the PGlite contract
 * tests now, and by the Phase 2 importer later. Column names come from the
 * row's own keys (fixed by the TypeScript contract), never from user data.
 */
export function insertSql(table: string, row: object): { text: string; params: unknown[] } {
  if (!/^[a-z_]+$/.test(table)) throw new Error(`Bad table name ${table}`);
  const entries = Object.entries(row);
  const jsonb = new Set(JSONB_COLUMNS[table] ?? []);
  const cols = entries.map(([k]) => {
    if (!/^[a-z_]+$/.test(k)) throw new Error(`Bad column name ${k}`);
    return k;
  });
  const placeholders = entries.map(([k], i) => (jsonb.has(k) ? `$${i + 1}::jsonb` : `$${i + 1}`));
  const params = entries.map(([k, v]) => (jsonb.has(k) && v !== null ? JSON.stringify(v) : v));
  return { text: `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${placeholders.join(", ")})`, params };
}
