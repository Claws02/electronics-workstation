import handRaw from "../../data/parts.jsonl?raw";
import watchRaw from "../../data/watch.jsonl?raw";
import { combinePartsDbs, parsePartsDb, type PartsDb } from "../domain/partsdb";
import { schemaRegistry } from "../domain/schema";

const known = (id: string) => schemaRegistry.latest(id) !== undefined;

/**
 * The compact parts database, bundled at build time from two files:
 * data/parts.jsonl (go-to and design rows, written by hand) and data/watch.jsonl
 * (rows from the weekly components watch, written by its export).
 * Rows that fail validation are left out and reported, never shown half-checked.
 */
export const partsDb: PartsDb = combinePartsDbs([
  { name: "parts.jsonl", db: parsePartsDb(handRaw, known) },
  { name: "watch.jsonl", db: parsePartsDb(watchRaw, known) }
]);
