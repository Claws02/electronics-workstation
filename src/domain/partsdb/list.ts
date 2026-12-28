import { COMMON_FIELDS, GROUP_FIELDS } from "./fields";
import { LCSC_EXTRA_FIELDS } from "./lcsc";
import { GROUP_LABEL } from "./query";
import { PART_GROUPS } from "./types";

/**
 * The shared parts list's index, written to `data/list.json` by `npm run parts:list`.
 *
 * Tools outside this repo (the CLAW design workshop's part picker, the "Ask the parts
 * database" page) read the same `data/` files as the app. They start here, so they learn
 * which files make up the list and what each field is called from one place, and a new
 * file or part group reaches them without a change to their own code.
 *
 * It holds no counts, dates or hashes on purpose: the weekly watch export rewrites
 * `watch.jsonl` on its own, and that must not make this file out of date.
 */
export const PARTS_LIST_VERSION = 1;

/** "rows" = one PartRow per line; "lcsc" = the LCSC catalog format (header line, then arrays). */
export type PartsListFormat = "rows" | "lcsc";

export interface PartsListFile {
  name: string;
  format: PartsListFormat;
  holds: string;
}

/** Every file of the list. Where an id is in two "rows" files, the earlier file's row wins. */
export const PARTS_LIST_FILES: readonly PartsListFile[] = [
  { name: "parts.jsonl", format: "rows", holds: "Hand-checked go-to and design parts" },
  { name: "watch.jsonl", format: "rows", holds: "New parts from the weekly components watch" },
  { name: "lcsc.jsonl", format: "lcsc", holds: "LCSC catalog parts (seller's data, not checked against datasheets)" }
];

export interface PartsList {
  fmt: "claw-parts-list";
  v: number;
  files: readonly PartsListFile[];
  /** Fields every group shares: key → label. */
  common: Record<string, string>;
  /** Fields only the LCSC catalog has: key → label. */
  lcscExtra: Record<string, string>;
  /** Part groups in display order, each with its standard fields: key → label. */
  groups: Record<string, { name: string; fields: Record<string, string> }>;
}

const toLabels = (fields: readonly { k: string; label: string }[]) => Object.fromEntries(fields.map((f) => [f.k, f.label]));

export function buildPartsList(): PartsList {
  return {
    fmt: "claw-parts-list",
    v: PARTS_LIST_VERSION,
    files: PARTS_LIST_FILES,
    common: toLabels(COMMON_FIELDS),
    lcscExtra: { ...LCSC_EXTRA_FIELDS },
    groups: Object.fromEntries(PART_GROUPS.map((g) => [g, { name: GROUP_LABEL[g], fields: toLabels(GROUP_FIELDS[g]) }]))
  };
}

export const renderPartsList = (): string => JSON.stringify(buildPartsList(), null, 2) + "\n";
