-- WireCross schema for Aurora DSQL. Apply once per cluster, connected as admin.
-- DSQL rules this file follows: no foreign keys, triggers, stored procedures or extensions,
-- and one DDL statement per transaction (psql autocommit does this).
-- Tables live in their own schema because a non-admin role cannot use `public`.

CREATE SCHEMA wirecross;

CREATE TABLE wirecross.user_profiles (
  user_id UUID PRIMARY KEY,
  handle TEXT,
  skill_level TEXT,
  focus_track TEXT,
  hardware_setup TEXT,
  xp INT,
  streak_days INT,
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ
);

CREATE TABLE wirecross.curriculum_units (
  unit_id TEXT PRIMARY KEY,
  order_index INT,
  slug TEXT,
  title TEXT,
  description TEXT,
  track TEXT
);

CREATE TABLE wirecross.lab_definitions (
  lab_id TEXT PRIMARY KEY,
  unit_id TEXT,
  order_index INT,
  slug TEXT,
  title TEXT,
  difficulty TEXT,
  xp_reward INT,
  spec_json TEXT,
  is_published BOOLEAN
);

CREATE TABLE wirecross.user_lab_progress (
  user_id UUID,
  lab_id TEXT,
  status TEXT,
  best_patch_code TEXT,
  attempts INT,
  coach_tier_used INT,
  xp_earned INT,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, lab_id)
);

-- Account ids deleted in the last day. Writes from their still-valid tokens are refused.
CREATE TABLE wirecross.deleted_accounts (
  user_id UUID PRIMARY KEY,
  deleted_at TIMESTAMPTZ
);
