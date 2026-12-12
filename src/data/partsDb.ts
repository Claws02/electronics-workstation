import raw from "../../data/parts.jsonl?raw";
import { parsePartsDb, type PartsDb } from "../domain/partsdb";
import { schemaRegistry } from "../domain/schema";

/**
 * The compact parts database, bundled at build time from data/parts.jsonl.
 * Rows that fail validation are left out and reported, never shown half-checked.
 */
export const partsDb: PartsDb = parsePartsDb(raw, (id) => schemaRegistry.latest(id) !== undefined);
