# Architecture

## Product boundary

The workstation is a decision-support system for electronics engineering. It helps users translate design intent into structured requirements, discover candidate parts, compare normalized specifications, and review evidence. It must not claim a design is safe or compliant merely because a part passes a filter.

## Recommended logical architecture

```text
Web / Desktop UI
  ├─ Project workspace
  ├─ Requirements builder
  ├─ Component explorer
  ├─ Comparison workspace
  ├─ BOM and substitution manager
  └─ Research / lifecycle alerts
          |
Application API (FastAPI initially)
  ├─ Component catalog service
  ├─ Requirements and selection service
  ├─ Comparison service
  ├─ Compatibility rule engine
  ├─ Source / provenance service
  ├─ Ingestion orchestration service
  └─ Project and BOM service
          |
PostgreSQL
  ├─ component identities
  ├─ category-specific specifications
  ├─ source documents and extracted facts
  ├─ offers / pricing / stock snapshots
  ├─ lifecycle events
  ├─ compatibility rules and test cases
  ├─ projects / requirements / candidate decisions
  └─ audit and revision history
          |
Object storage
  ├─ datasheets
  ├─ application notes
  ├─ errata / PCNs
  └─ extracted tables and source snapshots
          |
Ingestion workers
  ├─ official manufacturer APIs / feeds
  ├─ distributor APIs
  ├─ document extraction and parsing
  ├─ deduplication and entity resolution
  └─ validation queue / human review
```

## Recommended stack

- Frontend: React + TypeScript. Keep UI components separate from domain rules.
- API: Python + FastAPI. Python is a good fit for engineering calculations, document processing, and scientific libraries.
- Database: PostgreSQL. Use relational tables for identity, provenance, lifecycle, offers, and projects. Use JSONB for flexible category-specific attributes where appropriate, while preserving typed schema definitions.
- Search: PostgreSQL full-text and trigram search initially. Add a dedicated search engine only when measured scale or relevance needs justify it.
- Documents: S3-compatible object storage with checksums, immutable source versions, and metadata.
- Jobs: a durable queue and worker service for scheduled ingestion and reprocessing.
- AI: retrieval-grounded model calls for query interpretation and document assistance. The deterministic rule engine remains authoritative for pass/fail calculations.

## Data model: separate the entities

Avoid a single giant `components` table containing every possible attribute.

### Component identity
One canonical manufacturer part number (MPN) identity, with normalized manufacturer identity, aliases, family, category, package, and status.

### Specifications
Typed parameter values linked to a component and source fact. Include canonical parameter key, numeric/string/boolean value, unit, min/typ/max qualifier, test conditions, temperature, tolerance, and source reference. Do not collapse min, typical, max, and absolute maximum into one value.

### Source documents and facts
A source document has publisher, title, URL, revision, publication date, retrieval date, checksum, and document type. Each extracted fact points to the source document and ideally page/table/section. Keep raw extracted text separate from reviewed normalized values.

### Distributor offers
A component may have many offers. Store distributor SKU, currency, price breaks, stock, lead time, region, MOQ, packaging, and `observed_at`. Offers are not component identity and must expire or be refreshed.

### Lifecycle events
Track product status changes, PCNs, last-time-buy dates, replacement parts, and effective dates. Keep event history rather than overwriting the past.

### Relationships
Examples: pin-compatible alternative, functional alternative, recommended companion part, requires external inductor, requires gate driver, mating connector, supported firmware, and reference design. Every relationship needs evidence and scope.

### Engineering rules
Rules have category, version, applicability conditions, required input keys, calculation method, severity, rationale, references, and test fixtures. Rule changes must be versioned and regression-tested.

## Universal specification contract

Implemented for category parameters in `src/domain/schema/` (see `docs/ADDING_A_CATEGORY.md`). Parameter keys name the quantity; qualifiers live on each value.

Each parameter definition should declare:
- Stable key (e.g. `vds_max`, `rds_on_max`, `input_voltage_min`).
- Human label and engineering definition.
- Dimension and canonical unit.
- Allowed unit conversions.
- Data type and allowed qualifiers.
- Whether it is required, recommended, or optional for the category.
- Applicable operating/test conditions.
- Whether a value is absolute maximum, recommended operating, guaranteed min/max, or typical.
- Validation rules and plausible range.
- Comparison semantics and derating policy.

A component's specification value should include:
- numeric or typed value;
- canonical unit;
- original display value;
- qualifier;
- test condition;
- temperature;
- tolerance;
- source document and page/table;
- extraction method;
- verification status;
- valid-from / retrieved-at timestamps.

## Selection pipeline

1. Parse user intent into a proposed category and use-case description.
2. Ask only for missing mandatory design inputs; expose defaults and assumptions.
3. Convert user inputs into typed requirements with explicit units.
4. Apply hard constraints using deterministic rules.
5. Mark unknown when required data is absent or conditions are incomparable.
6. Apply category-specific engineering checks and derating.
7. Rank remaining candidates using declared preferences and explainable weights.
8. Show evidence, warnings, missing inputs, and why each candidate was ranked.
9. Allow engineer review, overrides with rationale, and saved decision snapshots.

Do not mix a user requirement with a datasheet absolute maximum without explicitly explaining the distinction. A nominal operating requirement should normally be checked against recommended operating limits, not merely absolute maximum ratings.

### Implemented in Phase 1 (0.3.0–0.5.0)

- Database contracts, the PostgreSQL schema and the device → server plan: see `docs/DATA_MIGRATION.md`.
- Decisions: `src/domain/design/decisions.ts` saves a requirements + verdict snapshot per building block; `decisionDrift` explains what changed since.

- Units: `src/domain/units/`. Values are stored canonical (SI, °C, %, bits). Memory sizes use 1024 (KB = 1024 B); data rates use SI. "g" resolves by the field's dimension (gram or standard gravity). Cross-dimension conversion throws.
- Records: each parameter holds a list of `SpecValue`s (canonical value, qualifier, source text, unit, conditions, source id, confidence); min/typ/max/abs values are never collapsed.
- Evaluation (`src/domain/evaluate.ts`), per comparison semantics:
  - at_least / at_most prefer guaranteed values (min/max/rec/rated/nominal). Typical-only values are WARNING at best. A max-only value of a spread parameter (e.g. current limit) is WARNING at best.
  - Absolute maximums must sit at least 20% above the need for PASS; closer is WARNING; beyond is FAIL.
  - window_covers uses recommended limits first, then guaranteed min/max, then a nominal (fixed) value, and absolute limits last (WARNING at best). A missing edge is UNKNOWN.
  - Values measured under conditions that differ by more than 5% from the design's conditions are WARNING. Missing test conditions add a note.
  - Several values of one qualifier: the one closest to the design's conditions, else the most conservative.

## Compatibility engine

Compatibility is not a single boolean. Model several levels:
- **Interface compatibility:** electrical levels, protocol, pinout, timing, bus topology.
- **Electrical compatibility:** voltage/current ranges, drive strength, loading, protection.
- **Power compatibility:** power budget, startup/inrush, transient behavior, conversion losses.
- **Thermal compatibility:** dissipation, thermal path, ambient, enclosure, derating.
- **Mechanical compatibility:** footprint, dimensions, mounting, connector mating.
- **Environmental compatibility:** temperature, vibration, humidity, ingress, radiation where relevant.
- **Lifecycle / sourcing compatibility:** availability, lifecycle, second source, lead time.
- **Regulatory / safety context:** applicable certifications and standards, with jurisdiction and revision.

Every check returns pass / fail / unknown / warning / not-applicable, plus calculation inputs, rule version, rationale, and evidence. Unknown must never be silently promoted to pass.

## AI boundaries

AI may:
- Turn natural language into draft requirements.
- Suggest relevant missing questions.
- Summarize datasheets with citations to exact pages/sections.
- Propose candidate categories and search queries.
- Explain deterministic calculation results.
- Identify possible emerging technology signals and classify confidence.

AI must not:
- Invent missing ratings or lifecycle status.
- Treat a typical value as a guaranteed limit.
- Treat an absolute maximum as a normal operating point.
- claim compatibility without running the appropriate rules.
- silently alter normalized source data.
- make unsupported future-product availability claims.

## Security and future commercialization

Even for a personal-first application:
- Keep secrets server-side; never put API keys in browser code.
- Respect provider API terms, rate limits, redistribution rules, and attribution requirements.
- Store user project data with access controls.
- Plan for tenant ownership and row-level authorization before adding commercial users.
- Log ingestion and engineering decision revisions.
- Provide export and deletion paths.
