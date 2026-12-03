/**
 * Regenerates docs/schemas/*.md and src/domain/schema/schemas.lock.json from the
 * built-in schema registry. Refuses to proceed if a published (non-draft)
 * schema version was modified or removed.
 *
 *   npm run schemas:sync
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { schemaRegistry } from "../src/domain/schema";
import { dictionaryFileName, renderDictionaryIndex, renderSchemaDictionary } from "../src/domain/schema/dictionary";
import { buildLock, findLockViolations, type SchemaLock } from "../src/domain/schema/lock";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const lockPath = join(root, "src/domain/schema/schemas.lock.json");
const docsDir = join(root, "docs/schemas");

const schemas = schemaRegistry.all();
const previous: SchemaLock = existsSync(lockPath) ? JSON.parse(readFileSync(lockPath, "utf8")) : {};
const violations = findLockViolations(previous, schemas);
if (violations.length) {
  console.error("Schema lock violations:\n" + violations.map((v) => `  - ${v.message}`).join("\n"));
  process.exit(1);
}

writeFileSync(lockPath, JSON.stringify(buildLock(schemas), null, 2) + "\n");

mkdirSync(docsDir, { recursive: true });
const expected = new Set<string>(["README.md"]);
for (const s of schemas) {
  const file = dictionaryFileName(s);
  expected.add(file);
  writeFileSync(join(docsDir, file), renderSchemaDictionary(s));
}
writeFileSync(join(docsDir, "README.md"), renderDictionaryIndex(schemas));
for (const file of readdirSync(docsDir)) {
  if (file.endsWith(".md") && !expected.has(file)) unlinkSync(join(docsDir, file));
}

for (const w of schemaRegistry.warnings()) console.warn(`warning [${w.code}] ${w.path}: ${w.message}`);
console.log(`Synced ${schemas.length} schema version(s): lock + docs/schemas/.`);
