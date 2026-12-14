-- Read-only provider capability checks (handoff step 7).
-- One row per check run. Real accounts are recorded here, not in `accounts`, until step 8 adds a
-- real adapter for them: nothing in the worker can route a delivery to a checked account.
-- The report is JSON text and never contains a token or the app secret.

CREATE TABLE capability_checks (
  check_id    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  platform    TEXT NOT NULL CHECK (platform IN ('linkedin', 'instagram', 'youtube')),
  account_ref TEXT,                        -- e.g. linkedin:<OpenID sub>; NULL when not signed in
  adapter     TEXT NOT NULL,               -- e.g. linkedin-official-api
  status      TEXT NOT NULL CHECK (status IN ('ok', 'not_configured', 'needs_sign_in', 'error')),
  checked_at  TEXT NOT NULL,               -- ISO 8601 UTC
  report      TEXT NOT NULL                -- JSON
);

CREATE INDEX capability_checks_latest ON capability_checks (platform, checked_at DESC);
