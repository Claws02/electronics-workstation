export * from "./types";
export { QUALIFIERS, isQualifier, isLimitQualifier, type Qualifier } from "./qualifiers";
export { CONDITIONS, getCondition, type ConditionDefinition } from "./conditions";
export { validateCategorySchema } from "./validate";
export { createSchemaRegistry, compareSemver, SchemaRegistryError, type SchemaRegistry } from "./registry";
export { BUILTIN_SCHEMAS } from "./categories";

import { BUILTIN_SCHEMAS } from "./categories";
import { createSchemaRegistry } from "./registry";

/** The application's schema registry, built from the built-in schemas. Throws at import if any schema is invalid. */
export const schemaRegistry = createSchemaRegistry(BUILTIN_SCHEMAS);
