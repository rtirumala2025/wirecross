-- WireCross Aurora DSQL schema.
-- DSQL rules this file follows: no foreign keys, triggers, stored procedures or extensions,
-- and UUID keys. Run one statement at a time (psql does this by default). Re-running it fails
-- once the tables exist, so apply it once per cluster.

CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY,
  handle TEXT,
  created_at TIMESTAMPTZ
);

CREATE TABLE scenario_progress (
  user_id UUID NOT NULL,
  scenario_id TEXT NOT NULL,
  status TEXT NOT NULL,
  flag_captured_at TIMESTAMPTZ,
  patch_code TEXT,
  updated_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, scenario_id)
);
