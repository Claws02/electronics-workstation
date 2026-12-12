import raw from "../../data/lcsc.jsonl?raw";
import { parseLcscCatalog, type LcscCatalog } from "../domain/partsdb/lcsc";

/**
 * The bulk LCSC tier (data/lcsc.jsonl), parsed once. Import this module
 * dynamically (`import("../../data/lcscCatalog")`) so the few hundred KB load
 * only when someone opens the LCSC catalog, not with the app.
 */
export const lcscCatalog: LcscCatalog = parseLcscCatalog(raw);
