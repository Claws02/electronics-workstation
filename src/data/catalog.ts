import { schemaRegistry } from "../domain/schema";
import type { ComponentRecord } from "../domain/types";
import { buildUserPart, type UserPartInput } from "../domain/userParts";
import { datasheetParts } from "./datasheetParts";
import { sampleComponents } from "./sampleComponents";

export interface Catalog {
  components: ComponentRecord[];
  /** Saved user parts that no longer validate (e.g. after a schema change), kept in storage but not shown. */
  invalid: Array<{ input: UserPartInput; errors: string[] }>;
}

let cacheKey: readonly UserPartInput[] | undefined;
let cache: Catalog | undefined;

/** Sample records, datasheet-transcribed parts, plus the user's entered parts (rebuilt through schema validation). Memoized per array. */
export function buildCatalog(userParts: readonly UserPartInput[]): Catalog {
  if (cache && cacheKey === userParts) return cache;
  const components = [...sampleComponents, ...datasheetParts];
  const invalid: Catalog["invalid"] = [];
  for (const input of userParts) {
    const r = buildUserPart(input, schemaRegistry);
    if (r.ok) components.push(r.record);
    else invalid.push({ input, errors: r.errors });
  }
  cacheKey = userParts;
  cache = { components, invalid };
  return cache;
}
