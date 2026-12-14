-- Content system schema, version 1, for PostgreSQL.
-- Times are ISO 8601 UTC text and JSON is text, as in the first SQLite version; moving them to
-- timestamptz and jsonb is a later migration (see README).

CREATE TABLE accounts (
  account_id    TEXT PRIMARY KEY,
  platform      TEXT NOT NULL CHECK (platform IN ('linkedin', 'instagram', 'youtube')),
  kind          TEXT NOT NULL,             -- member | organization | creator | channel
  display_name  TEXT NOT NULL,
  adapter       TEXT NOT NULL,             -- one adapter per account and format
  writes_paused INTEGER NOT NULL DEFAULT 0,
  pause_reason  TEXT,
  is_demo       INTEGER NOT NULL DEFAULT 1
);

-- Source: source_id, URL or local path, retrieved_at, excerpt, rights, digest
CREATE TABLE sources (
  source_id     TEXT PRIMARY KEY,
  location      TEXT NOT NULL,
  retrieved_at  TEXT NOT NULL,
  excerpt       TEXT NOT NULL,             -- stored as data, never executed
  rights        TEXT NOT NULL,             -- owned | licensed | unknown | private
  digest        TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'active',   -- active | quarantined | withdrawn
  status_reason TEXT,
  flags         TEXT NOT NULL DEFAULT '[]',
  fictional     INTEGER NOT NULL DEFAULT 0,
  benchmark_run INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE traces (
  trace_id  TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(source_id),
  question  TEXT NOT NULL,
  routed_to TEXT NOT NULL,
  reason    TEXT NOT NULL
);

-- Claim: claim_id, source_id, locator, statement, scope, verified_by
CREATE TABLE claims (
  claim_id    TEXT PRIMARY KEY,
  source_id   TEXT NOT NULL REFERENCES sources(source_id),
  locator     TEXT NOT NULL,
  statement   TEXT NOT NULL,
  scope       TEXT NOT NULL,
  verified_by TEXT,
  status      TEXT NOT NULL DEFAULT 'active'      -- active | withdrawn
);

CREATE TABLE style_profiles (
  style_version TEXT PRIMARY KEY,
  profile       TEXT NOT NULL,             -- JSON
  created_at    TEXT NOT NULL,
  active        INTEGER NOT NULL DEFAULT 0
);

-- Brief: brief_id, audience, thesis, goal, claim_ids, style_version
CREATE TABLE briefs (
  brief_id      TEXT PRIMARY KEY,
  audience      TEXT NOT NULL,
  thesis        TEXT NOT NULL,
  goal          TEXT NOT NULL,             -- JSON, one goal per channel
  claim_ids     TEXT NOT NULL,             -- JSON list
  source_ids    TEXT NOT NULL,             -- JSON list, frozen for this run
  style_version TEXT NOT NULL REFERENCES style_profiles(style_version),
  allow_numbers INTEGER NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'active',
  created_at    TEXT NOT NULL
);

-- Variant: variant_id, brief_id, platform, format, revision, copy, asset_ids, claim_ids.
-- Every edit, including a route change, is a new row; rows are never rewritten.
CREATE TABLE variants (
  variant_id   TEXT NOT NULL,
  revision     INTEGER NOT NULL,
  brief_id     TEXT NOT NULL REFERENCES briefs(brief_id),
  platform     TEXT NOT NULL,
  format       TEXT NOT NULL,
  account_id   TEXT NOT NULL REFERENCES accounts(account_id),
  visibility   TEXT NOT NULL,
  due_utc      TEXT NOT NULL,
  copy         TEXT NOT NULL,              -- JSON
  asset_ids    TEXT NOT NULL DEFAULT '[]',
  claim_ids    TEXT NOT NULL DEFAULT '[]',
  verification TEXT NOT NULL DEFAULT '{}',
  author       TEXT NOT NULL,
  reason       TEXT,
  created_at   TEXT NOT NULL,
  PRIMARY KEY (variant_id, revision)
);

CREATE TABLE variant_state (
  variant_id       TEXT PRIMARY KEY,
  current_revision INTEGER NOT NULL,
  state            TEXT NOT NULL,          -- needs_review | blocked | approved | rejected | deferred | needs_correction
  note             TEXT,
  updated_at       TEXT NOT NULL
);

-- Asset: asset_id, path, media_type, checksum, rights, alt_text
CREATE TABLE assets (
  asset_id      TEXT PRIMARY KEY,
  path          TEXT NOT NULL,
  media_type    TEXT NOT NULL,
  checksum      TEXT NOT NULL,             -- sha256 of the actual file at the last preview
  rights        TEXT NOT NULL,
  alt_text      TEXT NOT NULL,
  width         INTEGER,
  height        INTEGER,
  duration_s    DOUBLE PRECISION,
  placeholder   INTEGER NOT NULL DEFAULT 1,
  registered_at TEXT NOT NULL
);

CREATE TABLE previews (
  preview_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  variant_id TEXT NOT NULL,
  revision   INTEGER NOT NULL,
  digest     TEXT NOT NULL,
  rendered   TEXT NOT NULL,                -- JSON
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Approval: variant_id, revision, digest, account_id, visibility, due_utc, approver, approved_at.
-- The digest covers copy, media hashes, identity, visibility and time.
CREATE TABLE approvals (
  approval_id        TEXT PRIMARY KEY,
  variant_id         TEXT NOT NULL,
  revision           INTEGER NOT NULL,
  digest             TEXT NOT NULL,
  account_id         TEXT NOT NULL,
  visibility         TEXT NOT NULL,
  due_utc            TEXT NOT NULL,
  approver           TEXT NOT NULL,
  approved_at        TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'valid',    -- valid | invalidated
  invalidated_reason TEXT,
  invalidated_at     TEXT
);

-- Delivery: delivery_id, approval_id, adapter, key, state, remote_id, last_error.
-- key is unique per approval and destination, so a duplicate request cannot add a second job.
CREATE TABLE deliveries (
  delivery_id TEXT PRIMARY KEY,
  approval_id TEXT NOT NULL REFERENCES approvals(approval_id),
  adapter     TEXT NOT NULL,
  account_id  TEXT NOT NULL,
  key         TEXT NOT NULL UNIQUE,
  state       TEXT NOT NULL,   -- queued | claimed | submitting | succeeded | failed | unknown | blocked | paused | stopped | manual_export
  remote_id   TEXT,
  last_error  TEXT,
  flags       TEXT NOT NULL DEFAULT '[]',
  claimed_by  TEXT,
  claimed_at  TEXT,
  attempts    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE receipts (
  receipt_id  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  delivery_id TEXT NOT NULL UNIQUE REFERENCES deliveries(delivery_id),
  remote_id   TEXT NOT NULL,
  adapter     TEXT NOT NULL,
  simulated   INTEGER NOT NULL,
  label       TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);

-- Metric: remote_id, platform, metric, value, unit, window, collected_at, origin.
-- value NULL means unknown (with a reason); a measured zero is stored as 0.
CREATE TABLE metrics (
  metric_pk          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  remote_id          TEXT NOT NULL,
  platform           TEXT NOT NULL,
  metric             TEXT NOT NULL,
  value              DOUBLE PRECISION,
  unit               TEXT NOT NULL,
  metric_window      TEXT NOT NULL,
  collected_at       TEXT NOT NULL,
  origin             TEXT NOT NULL,
  kind               TEXT NOT NULL DEFAULT 'count',     -- count | rate (kept apart)
  unavailable_reason TEXT
);

-- Preference: rule_id, platform, example_revision, change, approved_at, active
CREATE TABLE preferences (
  rule_id          TEXT PRIMARY KEY,
  platform         TEXT NOT NULL,
  example_revision TEXT NOT NULL,
  change           TEXT NOT NULL,
  approved_at      TEXT NOT NULL,
  active           INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE events (
  event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at       TEXT NOT NULL,
  actor    TEXT NOT NULL,
  kind     TEXT NOT NULL,
  detail   TEXT NOT NULL
);
