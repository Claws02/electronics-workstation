-- Circuit Intelligence Workstation — initial relational schema (contract 1.0.0).
--
-- Target: PostgreSQL 15+. Not deployed yet (Phase 1 has no backend); this file is
-- the contract the Phase 2 backend implements, and tests load it into an
-- in-memory Postgres (PGlite) to prove the app's data fits it.
--
-- Conventions
-- - Canonical units only in numeric columns (see src/domain/units/dimensions.ts).
-- - Qualifiers live on facts, never in parameter keys.
-- - Nothing is updated in place where history matters: facts are superseded,
--   decisions are superseded, lifecycle is an event log.
-- - Text ids: client-generated UUIDs or stable slugs, so on-device data imports
--   without re-keying.

-- ---------- Category schemas ----------

CREATE TABLE category_schema (
  id            text        NOT NULL,
  version       text        NOT NULL CHECK (version ~ '^\d+\.\d+\.\d+$'),
  status        text        NOT NULL CHECK (status IN ('draft', 'active', 'deprecated')),
  label         text        NOT NULL,
  family        text        NOT NULL,
  description   text        NOT NULL,
  fingerprint   text        NOT NULL,
  definition    jsonb       NOT NULL,          -- full schema document as published
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, version)
);

CREATE TABLE parameter_definition (
  category_id        text    NOT NULL,
  schema_version     text    NOT NULL,
  key                text    NOT NULL CHECK (key ~ '^[a-z][a-z0-9_]*$'),
  label              text    NOT NULL,
  data_type          text    NOT NULL CHECK (data_type IN ('quantity', 'boolean', 'enum', 'enum_set', 'ordinal', 'text')),
  dimension          text,
  canonical_unit     text,
  comparison         text    NOT NULL CHECK (comparison IN ('at_least', 'at_most', 'window_covers', 'target', 'match', 'includes', 'flag', 'informational')),
  requiredness       text    NOT NULL CHECK (requiredness IN ('required', 'recommended', 'optional')),
  level              text    NOT NULL CHECK (level IN ('simple', 'engineering', 'expert')),
  allowed_qualifiers text[]  NOT NULL DEFAULT '{}',
  conditions         text[]  NOT NULL DEFAULT '{}',
  options            jsonb,                    -- enum options, ordered for ordinals
  plausible_min      double precision,
  plausible_max      double precision,
  derating_policy    text,
  PRIMARY KEY (category_id, schema_version, key),
  FOREIGN KEY (category_id, schema_version) REFERENCES category_schema (id, version),
  CHECK ((data_type = 'quantity') = (dimension IS NOT NULL AND canonical_unit IS NOT NULL))
);

-- ---------- Sources ----------

CREATE TABLE source_document (
  id                text        PRIMARY KEY,
  source_type       text        NOT NULL CHECK (source_type IN ('datasheet', 'manufacturer-page', 'distributor', 'application-note', 'pcn', 'errata', 'research', 'manual', 'other')),
  publisher         text        NOT NULL,
  title             text        NOT NULL,
  url               text        CHECK (url IS NULL OR url ~ '^https?://'),
  document_revision text,
  published_at      date,
  retrieved_at      timestamptz NOT NULL,
  content_sha256    text        CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[0-9a-f]{64}$'),
  notes             text
);

-- ---------- Components ----------

CREATE TABLE component (
  id              text        PRIMARY KEY,
  manufacturer    text        NOT NULL CHECK (btrim(manufacturer) <> ''),
  mpn             text        NOT NULL CHECK (btrim(mpn) <> ''),
  name            text        NOT NULL,
  family          text        NOT NULL,
  category_id     text        NOT NULL,
  schema_version  text        NOT NULL,
  description     text        NOT NULL DEFAULT '',
  package         text,
  mounting        text,
  lifecycle       text        NOT NULL DEFAULT 'unknown' CHECK (lifecycle IN ('active', 'not-recommended-for-new-design', 'obsolete', 'unknown')),
  datasheet_url   text        CHECK (datasheet_url IS NULL OR datasheet_url ~ '^https?://'),
  product_url     text        CHECK (product_url IS NULL OR product_url ~ '^https?://'),
  origin          text        NOT NULL CHECK (origin IN ('sample', 'user-entered', 'ingested')),
  tags            text[]      NOT NULL DEFAULT '{}',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (category_id, schema_version) REFERENCES category_schema (id, version)
);
-- One identity per manufacturer part number (case-insensitive).
CREATE UNIQUE INDEX component_identity ON component (lower(manufacturer), lower(mpn));
CREATE INDEX component_category ON component (category_id);

-- One stated value of one parameter. Several rows per parameter are normal
-- (min/typ/max, or the same qualifier under different test conditions).
CREATE TABLE spec_fact (
  id              bigserial   PRIMARY KEY,
  component_id    text        NOT NULL REFERENCES component (id) ON DELETE CASCADE,
  category_id     text        NOT NULL,
  schema_version  text        NOT NULL,
  parameter_key   text        NOT NULL,
  qualifier       text        CHECK (qualifier IN ('min', 'typ', 'max', 'rec_min', 'rec_max', 'abs_min', 'abs_max', 'rated', 'nominal')),
  value_num       double precision,           -- canonical unit
  value_text      text,
  value_bool      boolean,
  value_set       text[],
  unit_as_written text,
  source_text     text        NOT NULL,       -- exactly as the source wrote it; never used for arithmetic
  conditions      jsonb       NOT NULL DEFAULT '{}'::jsonb,   -- condition key -> canonical number
  condition_text  text,
  source_id       text        REFERENCES source_document (id),
  confidence      text        NOT NULL CHECK (confidence IN ('manufacturer-verified', 'distributor-listed', 'community', 'inferred', 'user-entered', 'unverified')),
  note            text,
  superseded_by   bigint      REFERENCES spec_fact (id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (category_id, schema_version, parameter_key) REFERENCES parameter_definition (category_id, schema_version, key),
  -- Exactly one value column is set.
  CHECK (num_nonnulls(value_num, value_text, value_bool, value_set) = 1),
  -- Numbers carry a qualifier; non-numbers never do.
  CHECK ((value_num IS NOT NULL) = (qualifier IS NOT NULL)),
  CHECK (jsonb_typeof(conditions) = 'object')
);
CREATE INDEX spec_fact_lookup ON spec_fact (category_id, parameter_key, qualifier, value_num) WHERE superseded_by IS NULL;
CREATE INDEX spec_fact_component ON spec_fact (component_id);

-- Staging for facts read out of documents (by a person or an extraction tool).
-- Nothing reaches spec_fact without review.
CREATE TABLE extracted_fact (
  id              bigserial   PRIMARY KEY,
  source_id       text        NOT NULL REFERENCES source_document (id),
  component_id    text        REFERENCES component (id) ON DELETE CASCADE,
  page            integer     CHECK (page IS NULL OR page > 0),
  raw_text        text        NOT NULL,
  proposed_key    text,
  proposed_value  jsonb       NOT NULL,
  extractor       text        NOT NULL,       -- 'person', or tool name + version
  status          text        NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'accepted', 'rejected')),
  reviewed_by     text,
  reviewed_at     timestamptz,
  spec_fact_id    bigint      REFERENCES spec_fact (id),
  CHECK ((status = 'proposed') = (reviewed_at IS NULL)),
  CHECK (status <> 'accepted' OR spec_fact_id IS NOT NULL)
);

-- ---------- Market and lifecycle (filled from Phase 3) ----------

CREATE TABLE distributor_offer (
  id            bigserial   PRIMARY KEY,
  component_id  text        NOT NULL REFERENCES component (id) ON DELETE CASCADE,
  distributor   text        NOT NULL,
  sku           text        NOT NULL,
  url           text        CHECK (url IS NULL OR url ~ '^https?://'),
  currency      char(3)     CHECK (currency ~ '^[A-Z]{3}$'),
  price_breaks  jsonb       NOT NULL DEFAULT '[]'::jsonb,   -- [{"qty": 1, "unit_price": 1.23}, ...]
  stock         integer     CHECK (stock IS NULL OR stock >= 0),
  moq           integer     CHECK (moq IS NULL OR moq > 0),
  packaging     text,
  fetched_at    timestamptz NOT NULL,
  UNIQUE (distributor, sku, fetched_at),
  CHECK (jsonb_typeof(price_breaks) = 'array')
);

CREATE TABLE lifecycle_event (
  id              bigserial   PRIMARY KEY,
  component_id    text        NOT NULL REFERENCES component (id) ON DELETE CASCADE,
  status          text        NOT NULL CHECK (status IN ('active', 'not-recommended-for-new-design', 'obsolete', 'unknown')),
  effective_date  date        NOT NULL,
  source_id       text        REFERENCES source_document (id),
  notes           text
);

CREATE TABLE component_relationship (
  from_id     text NOT NULL REFERENCES component (id) ON DELETE CASCADE,
  to_id       text NOT NULL REFERENCES component (id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('alternate', 'pin_compatible', 'functional_equivalent', 'successor', 'companion', 'requires')),
  source_id   text REFERENCES source_document (id),
  notes       text,
  PRIMARY KEY (from_id, to_id, kind),
  CHECK (from_id <> to_id)
);

-- ---------- Rules ----------

-- Versioned evaluation rules (Phase 1 rules live in src/domain/evaluate.ts;
-- this table records which engine/rule version produced a result).
CREATE TABLE rule_definition (
  id          text        NOT NULL,
  version     text        NOT NULL,
  category_id text,
  description text        NOT NULL,
  logic       jsonb       NOT NULL,
  PRIMARY KEY (id, version)
);

-- ---------- Projects ----------

CREATE TABLE project (
  id              text        PRIMARY KEY,
  name            text        NOT NULL,
  idea            text        NOT NULL DEFAULT '',
  architecture_id text,
  notes           jsonb       NOT NULL DEFAULT '{}'::jsonb,
  power_rails     jsonb       NOT NULL DEFAULT '{}'::jsonb,   -- sizing inputs per subsystem
  created_at      timestamptz NOT NULL,
  updated_at      timestamptz NOT NULL,
  CHECK (updated_at >= created_at)
);

CREATE TABLE project_requirement (
  id              bigserial   PRIMARY KEY,
  project_id      text        REFERENCES project (id) ON DELETE CASCADE,  -- NULL: device-level per-category default
  subsystem_id    text,
  category_id     text        NOT NULL,
  parameter_key   text        NOT NULL,
  value_num       double precision,
  min_num         double precision,
  max_num         double precision,
  tolerance_pct   double precision CHECK (tolerance_pct IS NULL OR tolerance_pct >= 0),
  options         text[],
  flag            boolean,
  unit            text,
  conditions      jsonb       NOT NULL DEFAULT '{}'::jsonb,
  required        boolean     NOT NULL,
  weight          double precision NOT NULL CHECK (weight >= 0),
  rationale       text,
  origin          text        NOT NULL CHECK (origin IN ('template', 'user', 'design')),
  CHECK (min_num IS NULL OR max_num IS NULL OR min_num <= max_num)
);

CREATE TABLE shortlist_entry (
  project_id    text        NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  subsystem_id  text        NOT NULL,
  component_id  text        NOT NULL REFERENCES component (id),
  added_at      timestamptz NOT NULL,
  PRIMARY KEY (project_id, subsystem_id, component_id)
);

-- A choice and the evidence it was made on. Snapshots are immutable; a new
-- choice supersedes the old one instead of overwriting it.
CREATE TABLE selection_decision (
  id                    text        PRIMARY KEY,
  project_id            text        NOT NULL REFERENCES project (id) ON DELETE CASCADE,
  subsystem_id          text        NOT NULL,
  component_id          text        REFERENCES component (id) ON DELETE SET NULL,
  component_label       text        NOT NULL,   -- frozen "Manufacturer MPN"
  category_id           text        NOT NULL,
  schema_version        text        NOT NULL,
  note                  text        NOT NULL DEFAULT '',
  verdict               text        NOT NULL CHECK (verdict IN ('qualified', 'conditional', 'disqualified', 'insufficient-data')),
  score                 integer     NOT NULL CHECK (score BETWEEN 0 AND 100),
  requirements_snapshot jsonb       NOT NULL,
  engine_version        text        NOT NULL,
  decided_at            timestamptz NOT NULL,
  superseded_at         timestamptz,
  CHECK (jsonb_typeof(requirements_snapshot) = 'array')
);
-- At most one current decision per building block.
CREATE UNIQUE INDEX selection_decision_current ON selection_decision (project_id, subsystem_id) WHERE superseded_at IS NULL;

CREATE TABLE rule_result (
  id            bigserial   PRIMARY KEY,
  decision_id   text        REFERENCES selection_decision (id) ON DELETE CASCADE,
  component_id  text        REFERENCES component (id) ON DELETE CASCADE,
  parameter_key text        NOT NULL,
  label         text        NOT NULL,
  status        text        NOT NULL CHECK (status IN ('pass', 'warning', 'fail', 'unknown', 'not_applicable')),
  explanation   text        NOT NULL,
  engine_version text       NOT NULL,
  evaluated_at  timestamptz NOT NULL
);
CREATE INDEX rule_result_decision ON rule_result (decision_id);
