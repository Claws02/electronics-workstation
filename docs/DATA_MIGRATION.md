# Data contracts and migration plan (contract 1.0.0)

Phase 1 stores everything in the browser. This document says how that data moves into the server database (Phase 2.5, the backend foundation, before Phase 3 ingestion) without loss or reinterpretation, and how the database is versioned after that.

Pieces that exist today:

| Piece | Where | Tested by |
|---|---|---|
| PostgreSQL schema | `db/migrations/0001_initial.sql` | `src/domain/contracts/__tests__/postgres.test.ts` (real Postgres in memory via PGlite, dev-only) |
| Row contracts + mappers | `src/domain/contracts/rows.ts` (`CONTRACT_VERSION`, `ENGINE_VERSION`) | same test: the app's own samples, a user-entered part, a project and a decision are inserted |
| Parameterised INSERT builder | `src/domain/contracts/sql.ts` | same test |
| Device backup file | `src/ui/state/backup.ts` (format `ciw-backup` v1) | `src/ui/__tests__/backup.test.ts`, QA step 8 |

## Entity map: app model → tables

| App model | Table(s) | Notes |
|---|---|---|
| `CategorySchema` (registry) | `category_schema`, `parameter_definition` | `(id, version)` key. `fingerprint` matches `schema.lock.json`; the full document is kept in `definition`. Published versions are immutable here too: new version = new rows. |
| `SourceRecord` | `source_document` | URL must be http(s). |
| `ComponentRecord` | `component` | Identity is manufacturer + MPN (case-insensitive unique index). `origin`: `sample`, `user-entered` or `ingested` (Phase 3). |
| `SpecValue` (each one) | `spec_fact` | One row per value, never collapsed. Exactly one of `value_num / value_text / value_bool / value_set`; a number must have a qualifier. `parameter_key` is a foreign key into the parameter dictionary for that schema version, so a typo cannot be stored. `value_num` is canonical; `source_text` is shown, never computed on. Corrections set `superseded_by` instead of overwriting. |
| `Requirement` (device-level edits) | `project_requirement` with `project_id NULL` | Per category. |
| `Project` | `project` | Notes and sizing inputs stay `jsonb` until their shape settles. |
| `ShortlistEntry` | `shortlist_entry` | |
| `SelectionDecision` | `selection_decision` + `rule_result` | Requirements snapshot (`jsonb`) and verdict as they were, plus `engine_version`. At most one current decision per building block (partial unique index on `superseded_at IS NULL`); changing a choice supersedes the old row, so the history stays. |
| (Phase 3) | `extracted_fact`, `distributor_offer`, `lifecycle_event`, `component_relationship`, `rule_definition` | Tables exist so the design is checked now; nothing writes them in Phase 1. Offers, stock and lifecycle are always time-stamped. |

## Moving a device into the server (Phase 2.5)

1. The user downloads a backup on **Your data** (one JSON file).
2. The server's importer runs `parseBackup` (same validation as loading on the device: damaged projects, parts and decisions are dropped and reported, never guessed).
3. User parts are rebuilt with `buildUserPart`, so they pass the same schema and unit checks as on the device. Parts that no longer validate are reported and held back, not stored half-valid.
4. Rows are produced by the contract mappers and inserted in one transaction, in this order: `category_schema` / `parameter_definition` (if new) → `source_document` → `component` → `spec_fact` → `project` → `shortlist_entry` / `project_requirement` → `selection_decision` → `rule_result`. Any constraint failure rolls back the whole import.
5. A dry run (no commit) returns the same counts and warnings the device shows in its import preview.

**IDs.** Client ids (projects, parts, decisions) are random text ids and are kept as primary keys, so a re-import is idempotent and a phone and a computer can be merged. Sample parts keep their fixed ids. The server adds an owner column when accounts arrive (Phase 7); no id is reinterpreted.

**Duplicates.** Two devices may enter the same part under different ids. The manufacturer + MPN unique index stops the second insert; the importer then maps the second id to the existing component and reports it, rather than creating a twin.

## Versioning

- **Contract version** (`CONTRACT_VERSION`, semver) describes the row shapes and the backup's `data`. A backup whose contract major differs from the app's is refused with a clear message. Minor = additive (new optional column); major = a shape change that needs a converter.
- **Backup format version** (`BACKUP_VERSION`) covers the envelope only.
- **Saved-state version** (`STATE_VERSION`, now 2) covers localStorage; migrations live in `parsePersisted` and run for both saved state and imported backups.
- **SQL migrations** are numbered files in `db/migrations/`, append-only once deployed. Each new file gets its own PGlite test run before merge.
- **Engine version** (`ENGINE_VERSION`) is stored with each decision and rule result. Bump it when `evaluate.ts` or `thermal.ts` semantics change, so old verdicts are read as "made under the old rules", not silently re-judged.

## Rollback

- Device: the backup file is the rollback. *Replace* asks for confirmation; *Merge* never deletes.
- Server import: one transaction; on failure nothing is written.
- Schema: a migration that cannot be reversed by a down-script is deployed only after a database snapshot. Facts and decisions are superseded, not updated, so history survives forward migrations.

## Not in scope yet

Authentication, multi-tenant isolation, live distributor/API data (Phase 3), and sync. Merge is manual (file in, file out) until then.
