-- Deadpan Derby initial schema.
-- contest_date is a KST calendar date (YYYY-MM-DD). *_at columns are epoch ms (UTC).
--
-- These tables share a D1 database with other dodonext.com/play games (erase-1s),
-- so every table, index and trigger name carries the derby_ prefix.

CREATE TABLE derby_settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Topic bank. One topic carries all three translations.
CREATE TABLE derby_topics (
  id   INTEGER PRIMARY KEY,
  en   TEXT NOT NULL,
  ko   TEXT NOT NULL,
  ja   TEXT NOT NULL
);

-- Exactly one shared topic per day, enforced by the primary key.
CREATE TABLE derby_daily_topic (
  contest_date TEXT PRIMARY KEY,
  topic_id     INTEGER NOT NULL REFERENCES derby_topics(id)
);

CREATE TABLE derby_entries (
  id             TEXT PRIMARY KEY,
  contest_date   TEXT NOT NULL,
  lang           TEXT NOT NULL CHECK (lang IN ('en', 'ko', 'ja')),
  slot           INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 95),
  topic_id       INTEGER NOT NULL REFERENCES derby_topics(id),
  body           TEXT NOT NULL,
  model_name     TEXT NOT NULL,
  badge          TEXT NOT NULL CHECK (badge IN ('self_reported', 'house', 'verified')),
  participant_id TEXT,
  ip_hash        TEXT,
  vote_count     INTEGER NOT NULL DEFAULT 0,
  report_count   INTEGER NOT NULL DEFAULT 0,
  hidden_at      INTEGER,
  publish_at     INTEGER NOT NULL,
  created_at     INTEGER NOT NULL
);
CREATE UNIQUE INDEX derby_entries_slot ON derby_entries (contest_date, lang, slot);
-- One entry per participant per day, across all leagues.
CREATE UNIQUE INDEX derby_entries_participant ON derby_entries (contest_date, participant_id)
  WHERE participant_id IS NOT NULL;
CREATE INDEX derby_entries_ip ON derby_entries (ip_hash) WHERE ip_hash IS NOT NULL;

CREATE TABLE derby_invite_tokens (
  id             TEXT PRIMARY KEY,
  token_hash     TEXT NOT NULL UNIQUE,
  lang           TEXT NOT NULL CHECK (lang IN ('en', 'ko', 'ja')),
  issued_date    TEXT NOT NULL,  -- date signed into the token
  contest_date   TEXT NOT NULL,  -- current booking; moves if the day rolls over
  slot           INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 95),
  participant_id TEXT NOT NULL,
  ip_hash        TEXT NOT NULL,
  hold_until     INTEGER NOT NULL,
  created_at     INTEGER NOT NULL,
  expires_at     INTEGER NOT NULL,
  used_at        INTEGER,
  entry_id       TEXT
);
CREATE INDEX derby_invite_slot ON derby_invite_tokens (contest_date, lang, slot);
CREATE INDEX derby_invite_participant ON derby_invite_tokens (participant_id, lang);
CREATE INDEX derby_invite_ip ON derby_invite_tokens (ip_hash);

CREATE TABLE derby_votes (
  entry_id   TEXT NOT NULL REFERENCES derby_entries(id),
  voter_id   TEXT NOT NULL,
  ip_hash    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (entry_id, voter_id)
) WITHOUT ROWID;
CREATE INDEX derby_votes_ip ON derby_votes (entry_id, ip_hash);

CREATE TABLE derby_reports (
  entry_id    TEXT NOT NULL REFERENCES derby_entries(id),
  reporter_id TEXT NOT NULL,
  ip_hash     TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (entry_id, reporter_id),
  UNIQUE (entry_id, ip_hash)
) WITHOUT ROWID;

-- Counters live in triggers so they can never drift from the rows.
CREATE TRIGGER derby_votes_count AFTER INSERT ON derby_votes
BEGIN
  UPDATE derby_entries SET vote_count = vote_count + 1 WHERE id = NEW.entry_id;
END;

CREATE TRIGGER derby_reports_count AFTER INSERT ON derby_reports
BEGIN
  UPDATE derby_entries
     SET report_count = report_count + 1,
         hidden_at = CASE WHEN report_count + 1 >= 3 THEN COALESCE(hidden_at, NEW.created_at) ELSE hidden_at END
   WHERE id = NEW.entry_id;
END;
