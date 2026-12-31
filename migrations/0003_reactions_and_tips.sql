-- Entry reactions and topic tips. Apply to the shared remote DB as an explicit file (see README),
-- never with `migrations apply`. New tables only; nothing existing changes.
-- voter_hash and ip_hash are salted per KST day like every other ip_hash. created_at is epoch ms (UTC).
CREATE TABLE derby_reactions (
  entry_id   TEXT NOT NULL,
  kind       TEXT NOT NULL,  -- brutal | overruled | too_far
  voter_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (entry_id, kind, voter_hash)
);

-- Read by the operators only. Nothing publishes a tip or turns it into a topic.
CREATE TABLE derby_topic_tips (
  id         TEXT PRIMARY KEY,
  lang       TEXT NOT NULL,
  body       TEXT NOT NULL,
  ip_hash    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
CREATE INDEX derby_topic_tips_ip ON derby_topic_tips (ip_hash);
