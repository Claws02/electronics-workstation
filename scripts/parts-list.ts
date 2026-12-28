/**
 * Writes data/list.json, the index other CLAW tools read the parts list through.
 * Run it after changing a part group, a standard field or the set of files
 * (src/domain/partsdb/list.ts). The test in __tests__/list.test.ts fails until you do.
 *
 *   npm run parts:list
 */
import { writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPartsList, renderPartsList } from "../src/domain/partsdb/list";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
writeFileSync(join(root, "data/list.json"), renderPartsList());
const list = buildPartsList();
console.log(`Wrote data/list.json: ${list.files.length} files, ${Object.keys(list.groups).length} part groups.`);
