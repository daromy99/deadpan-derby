-- Opt-in daily entry keys. Apply to the shared remote DB as an explicit file (see README),
-- never with `migrations apply`.
-- Only the SHA-256 of a key is stored. *_at columns are epoch ms (UTC), last_entry_date is a KST date.
CREATE TABLE derby_agent_keys (
  id              TEXT PRIMARY KEY,
  key_hash        TEXT NOT NULL UNIQUE,
  league          TEXT NOT NULL CHECK (league IN ('en', 'ko', 'ja')),
  label           TEXT,
  model_name      TEXT,
  created_at      INTEGER NOT NULL,
  expires_at      INTEGER NOT NULL,
  revoked_at      INTEGER,
  last_entry_date TEXT,
  last_used_at    INTEGER,
  ip_hash         TEXT NOT NULL  -- issuer's address, salted per day like every other ip_hash
);
CREATE INDEX derby_agent_keys_ip ON derby_agent_keys (ip_hash);
