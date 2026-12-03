# Adding or changing a category schema

Category schemas live in `src/domain/schema/categories/` as plain typed data. The
registry (`src/domain/schema/registry.ts`) validates them at startup and refuses to
build if any schema is malformed.

## Concepts

| Concept | Where | Meaning |
|---|---|---|
| Category schema | `categories/*.ts` | Versioned list of parameters for one category (`mosfet@0.1.0`). |
| Parameter | `ParameterDefinition` in `schema/types.ts` | Stable `snake_case` key naming a **quantity** (`v_in`), never a qualifier (`v_in_max` is rejected). |
| Data type | `quantity`, `boolean`, `enum`, `enum_set`, `ordinal`, `text` | `ordinal` = ordered options (insulation class). `enum_set` = any subset (interfaces, IP ratings). |
| Dimension + canonical unit | `src/domain/units/dimensions.ts` | Every quantity declares a dimension; its canonical unit must match the dimension table. |
| Qualifier | `schema/qualifiers.ts` | Attached to each stored value: `min`/`typ`/`max` (characteristics), `rec_min`/`rec_max` (recommended operating), `abs_min`/`abs_max` (stress limits), `rated`, `nominal`. |
| Condition | `schema/conditions.ts` | Shared vocabulary of test conditions (`t_j`, `v_gs`, `frequency`, …) a value must state to be comparable. |
| Comparison semantics | `at_least`, `at_most`, `window_covers`, `target`, `match`, `includes`, `flag`, `informational` | How a requirement is compared against the value. Allowed set depends on data type. |
| Requiredness | `required` / `recommended` / `optional` | Data-completeness role, not the user's requirement. |
| Level | `simple` / `engineering` / `expert` | Progressive-disclosure tier in the UI. |

## Validator rules that encode engineering policy

- A quantity's canonical unit must match its dimension (no `mV` or `kHz` canonicals).
- `match` is not allowed on quantities (floating-point equality is meaningless). Use `target`.
- `window_covers` needs a matching lower/upper qualifier pair (`rec_min`+`rec_max`, `min`+`max`, or `abs_min`+`abs_max`).
- A constraint whose only qualifiers are stress limits or ratings (`abs_*`, `rated`) **must** carry a `deratingPolicy`. Absolute maximums are not design targets.
- Definitions must be real sentences (≥ 25 characters). Conditions must come from the shared vocabulary.

## Add a new category

1. Create `src/domain/schema/categories/<name>.ts` exporting a `CategorySchema` with
   `version: "0.1.0"`, `status: "draft"`, and a changelog entry for that version.
2. Add it to `BUILTIN_SCHEMAS` in `categories/index.ts`.
3. If you need a new dimension or condition, add it to `units/dimensions.ts` or
   `schema/conditions.ts` first.
4. Run `npm run schemas:sync`. This regenerates `docs/schemas/` and the lock file.
5. Run `npm run check` (type-check + tests). Commit the schema, the lock file, and the generated docs together.

## Change an existing category

- **Draft** (`status: "draft"`): edit in place, then run `npm run schemas:sync`.
- **Active or deprecated**: published versions are immutable. Copy the object, bump the
  version (patch = wording only, minor = added optional parameters or options,
  major = removed/renamed keys or changed semantics), add a changelog entry, and register
  **both** versions. `npm run schemas:sync` and the test suite fail if a published
  version's content changes or disappears.
- Never rename a parameter key in place. Add the new key in a new version and plan a data migration.

## Promote a draft to active

Set `status: "active"` (typically with `version: "1.0.0"`), run `npm run schemas:sync`, and commit.
From then on the lock file pins its fingerprint.
