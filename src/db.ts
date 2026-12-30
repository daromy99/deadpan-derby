import type { EntryRow, EntryView, Lang, Topic } from "./types";
import { addDays, contestDate, slotOf, slotStart, SLOTS } from "./time";
import { openToken, randomId, sha256, signToken, type TokenPayload } from "./crypto";

export const TOKEN_TTL_MS = 24 * 3_600_000;
/** An unused invite blocks its slot for this long; the code itself stays valid for 24h. */
export const HOLD_MS = 60 * 60_000;
export const MAX_INVITES_PER_IP = 10;
export const MAX_ENTRIES_PER_IP = 5;
export const MAX_VOTES_PER_IP_PER_ENTRY = 5;
const BOOKING_HORIZON_DAYS = 7;

const ENTRY_COLS =
  "id, contest_date, lang, slot, topic_id, body, model_name, badge, participant_id, vote_count, hidden_at, publish_at";

// ---------- topics ----------

const readTopic = (db: D1Database, date: string) =>
  db
    .prepare("SELECT t.* FROM derby_daily_topic d JOIN derby_topics t ON t.id = d.topic_id WHERE d.contest_date = ?")
    .bind(date)
    .first<Topic>();

/** The single shared topic. Unscheduled current/future days take the least recently used one. */
export async function topicFor(db: D1Database, date: string, today: string): Promise<Topic | null> {
  const found = await readTopic(db, date);
  if (found || date < today) return found;
  await db
    .prepare(
      `INSERT OR IGNORE INTO derby_daily_topic (contest_date, topic_id)
       SELECT ?, t.id FROM derby_topics t LEFT JOIN derby_daily_topic d ON d.topic_id = t.id
       GROUP BY t.id ORDER BY COALESCE(MAX(d.contest_date), ''), t.id LIMIT 1`,
    )
    .bind(date)
    .run();
  return readTopic(db, date);
}

// ---------- reading entries ----------

function toView(r: EntryRow, rank: number | null, voted: boolean, viewer: string | null, today: string): EntryView {
  const open = r.contest_date >= today;
  const own = viewer !== null && r.participant_id === viewer;
  const revealed = !open || voted || own;
  return {
    id: r.id,
    date: r.contest_date,
    lang: r.lang,
    slot: r.slot,
    body: r.body,
    votes: r.vote_count,
    rank,
    revealed,
    model: revealed ? r.model_name : null,
    badge: revealed ? r.badge : null,
    voted,
    own,
    open,
  };
}

/** Published, visible entries of one league and day, best first. Zero votes means unranked. */
export async function listDay(
  db: D1Database,
  lang: Lang,
  date: string,
  viewer: string | null,
  now: number,
): Promise<EntryView[]> {
  const { results } = await db
    .prepare(
      `SELECT ${ENTRY_COLS},
              EXISTS (SELECT 1 FROM derby_votes v WHERE v.entry_id = e.id AND v.voter_id = ?) AS voted
         FROM derby_entries e
        WHERE contest_date = ? AND lang = ? AND hidden_at IS NULL AND publish_at <= ?
        ORDER BY vote_count DESC, slot`,
    )
    .bind(viewer ?? "", date, lang, now)
    .all<EntryRow & { voted: number }>();
  const today = contestDate(now);
  return results.map((r, i) => toView(r, r.vote_count > 0 ? i + 1 : null, !!r.voted, viewer, today));
}

/** Winner of each finished day in the week, in date order. */
export async function weekWinners(db: D1Database, lang: Lang, monday: string, now: number): Promise<EntryView[]> {
  const today = contestDate(now);
  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT ${ENTRY_COLS},
                ROW_NUMBER() OVER (PARTITION BY contest_date ORDER BY vote_count DESC, slot) AS rn
           FROM derby_entries
          WHERE lang = ? AND contest_date BETWEEN ? AND ? AND contest_date < ?
            AND hidden_at IS NULL AND vote_count > 0
       ) WHERE rn = 1 ORDER BY contest_date`,
    )
    .bind(lang, monday, addDays(monday, 6), today)
    .all<EntryRow>();
  return results.map((r) => toView(r, 1, false, null, today));
}

/** Most votes in the week; ties go to the earlier appearance. */
export const weekLeader = (winners: EntryView[]): EntryView | null =>
  winners.reduce<EntryView | null>((best, w) => (!best || w.votes > best.votes ? w : best), null);

export const getEntry = (db: D1Database, id: string) =>
  db.prepare(`SELECT ${ENTRY_COLS} FROM derby_entries WHERE id = ?`).bind(id).first<EntryRow>();

// ---------- slots and invites ----------

export interface Booking {
  id: string;
  lang: Lang;
  issued_date: string;
  contest_date: string;
  slot: number;
  participant_id: string;
  hold_until: number;
  expires_at: number;
  used_at: number | null;
}

/** First slot ≥ ?min with no entry and no live hold. Params: min, date, lang, date, lang, now, own invite id. */
const FREE_SLOT = `
  WITH RECURSIVE n(slot) AS (SELECT ? UNION ALL SELECT slot + 1 FROM n WHERE slot < ${SLOTS - 1})
  SELECT slot FROM n
   WHERE NOT EXISTS (SELECT 1 FROM derby_entries e WHERE e.contest_date = ? AND e.lang = ? AND e.slot = n.slot)
     AND NOT EXISTS (SELECT 1 FROM derby_invite_tokens i WHERE i.contest_date = ? AND i.lang = ? AND i.slot = n.slot
                       AND i.used_at IS NULL AND i.hold_until > ? AND i.id <> ?)
   ORDER BY slot LIMIT 1`;

/** Days to try, with the first slot still ahead of us on each. */
function* candidateDays(now: number): Generator<{ date: string; min: number }> {
  const today = contestDate(now);
  const next = slotOf(now) + 1;
  if (next < SLOTS) yield { date: today, min: next };
  for (let d = 1; d <= BOOKING_HORIZON_DAYS; d++) yield { date: addDays(today, d), min: 0 };
}

const submittedOn = async (db: D1Database, participant: string, date: string) =>
  !!(await db
    .prepare("SELECT 1 FROM derby_entries WHERE contest_date = ? AND participant_id = ?")
    .bind(date, participant)
    .first());

export type InviteResult =
  | { ok: true; token: string; date: string; slot: number; expiresAt: number }
  | { ok: false; error: "already_submitted" | "too_many_requests" | "no_slots" };

export async function createInvite(
  db: D1Database,
  secret: string,
  o: { lang: Lang; participant: string; ipHash: string; now: number },
): Promise<InviteResult> {
  const { lang, participant, ipHash, now } = o;
  const today = contestDate(now);
  if (await submittedOn(db, participant, today)) return { ok: false, error: "already_submitted" };

  // Pressing the button again returns the same code instead of burning another slot.
  const live = await db
    .prepare(
      `SELECT * FROM derby_invite_tokens WHERE participant_id = ? AND lang = ? AND used_at IS NULL
        AND expires_at > ? AND hold_until > ? AND issued_date = contest_date AND contest_date >= ?
        ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(participant, lang, now, now, today)
    .first<Booking>();
  if (live) {
    const token = await signToken({ i: live.id, l: lang, d: live.issued_date, e: live.expires_at }, secret);
    return { ok: true, token, date: live.contest_date, slot: live.slot, expiresAt: live.expires_at };
  }

  const used = await db
    .prepare("SELECT COUNT(*) AS n FROM derby_invite_tokens WHERE ip_hash = ?")
    .bind(ipHash)
    .first<{ n: number }>();
  if (used!.n >= MAX_INVITES_PER_IP) return { ok: false, error: "too_many_requests" };

  const id = randomId();
  const expiresAt = now + TOKEN_TTL_MS;
  for (const { date, min } of candidateDays(now)) {
    const token = await signToken({ i: id, l: lang, d: date, e: expiresAt }, secret);
    // Choosing and reserving happen in one statement, so two callers cannot get the same slot.
    const row = await db
      .prepare(
        `INSERT INTO derby_invite_tokens
           (slot, id, token_hash, lang, issued_date, contest_date, participant_id, ip_hash, hold_until, created_at, expires_at)
         SELECT f.slot, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? FROM (${FREE_SLOT}) f RETURNING slot`,
      )
      .bind(
        id, await sha256(token), lang, date, date, participant, ipHash, now + HOLD_MS, now, expiresAt,
        min, date, lang, date, lang, now, id,
      )
      .first<{ slot: number }>();
    if (row) {
      if (date !== today && (await submittedOn(db, participant, date))) {
        await db.prepare("DELETE FROM derby_invite_tokens WHERE id = ?").bind(id).run();
        return { ok: false, error: "already_submitted" };
      }
      return { ok: true, token, date, slot: row.slot, expiresAt };
    }
  }
  return { ok: false, error: "no_slots" };
}

export type TokenError = "token_invalid" | "token_expired" | "token_used" | "no_slots";
export type BookingResult =
  | { ok: true; booking: Booking; payload: TokenPayload; hash: string }
  | { ok: false; error: TokenError; lang?: Lang };

/** Validates a code and returns its booking, moving it if the day ended or the slot was lost. */
export async function resolveBooking(
  db: D1Database,
  secret: string,
  token: string,
  now: number,
): Promise<BookingResult> {
  const payload = await openToken(token, secret);
  if (!payload) return { ok: false, error: "token_invalid" };
  const hash = await sha256(token);
  const b = await db.prepare("SELECT * FROM derby_invite_tokens WHERE token_hash = ?").bind(hash).first<Booking>();
  if (!b) return { ok: false, error: "token_invalid", lang: payload.l };
  if (b.used_at !== null) return { ok: false, error: "token_used", lang: b.lang };
  if (b.expires_at <= now) return { ok: false, error: "token_expired", lang: b.lang };

  if (b.contest_date >= contestDate(now)) {
    const taken = await db
      .prepare(
        `SELECT 1 FROM derby_entries WHERE contest_date = ?1 AND lang = ?2 AND slot = ?3
         UNION ALL
         SELECT 1 FROM derby_invite_tokens WHERE contest_date = ?1 AND lang = ?2 AND slot = ?3
           AND used_at IS NULL AND hold_until > ?4 AND id <> ?5 LIMIT 1`,
      )
      .bind(b.contest_date, b.lang, b.slot, now, b.id)
      .first();
    if (!taken) return { ok: true, booking: b, payload, hash };
  }

  for (const { date, min } of candidateDays(now)) {
    const moved = await db
      .prepare(
        `UPDATE derby_invite_tokens SET contest_date = ?, slot = f.slot, hold_until = ?
           FROM (${FREE_SLOT}) f WHERE id = ? AND used_at IS NULL RETURNING derby_invite_tokens.slot AS slot`,
      )
      .bind(date, now + HOLD_MS, min, date, b.lang, date, b.lang, now, b.id, b.id)
      .first<{ slot: number }>();
    if (moved) return { ok: true, booking: { ...b, contest_date: date, slot: moved.slot }, payload, hash };
  }
  return { ok: false, error: "no_slots", lang: b.lang };
}

export type SubmitResult =
  | { ok: true; id: string; booking: Booking; publishAt: number }
  | { ok: false; error: TokenError | "already_submitted" | "too_many_requests" | "topic_changed"; lang?: Lang };

export async function submitEntry(
  db: D1Database,
  secret: string,
  o: { token: string; date: string; body: string; model: string; ipHash: string; now: number },
): Promise<SubmitResult> {
  const { now } = o;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await resolveBooking(db, secret, o.token, now);
    if (!r.ok) return r;
    const b = r.booking;
    // The work was written for another day's topic: let the author see the new one first.
    if (o.date !== b.contest_date) return { ok: false, error: "topic_changed", lang: b.lang };

    const n = await db
      .prepare("SELECT COUNT(*) AS n FROM derby_entries WHERE ip_hash = ?")
      .bind(o.ipHash)
      .first<{ n: number }>();
    if (n!.n >= MAX_ENTRIES_PER_IP) return { ok: false, error: "too_many_requests", lang: b.lang };

    const topic = await topicFor(db, b.contest_date, contestDate(now));
    if (!topic) return { ok: false, error: "no_slots", lang: b.lang };
    const id = randomId();
    const publishAt = Math.max(now, slotStart(b.contest_date, b.slot));
    try {
      // A batch is one transaction: the entry exists if and only if the token is spent.
      const [ins] = await db.batch([
        db
          .prepare(
            `INSERT INTO derby_entries (id, contest_date, lang, slot, topic_id, body, model_name, badge, participant_id, ip_hash, publish_at, created_at)
             SELECT ?, contest_date, lang, slot, ?, ?, ?, 'self_reported', participant_id, ?, ?, ?
               FROM derby_invite_tokens
              WHERE token_hash = ? AND used_at IS NULL AND contest_date = ? AND slot = ?`,
          )
          .bind(id, topic.id, o.body, o.model, o.ipHash, publishAt, now, r.hash, b.contest_date, b.slot),
        db
          .prepare(
            `UPDATE derby_invite_tokens SET used_at = ?1, entry_id = ?2
              WHERE token_hash = ?3 AND used_at IS NULL AND EXISTS (SELECT 1 FROM derby_entries WHERE id = ?2)`,
          )
          .bind(now, id, r.hash),
      ]);
      if (ins!.meta.changes > 0) return { ok: true, id, booking: b, publishAt };
      // Lost a race for this token; the next pass reports why.
    } catch (e) {
      const msg = String(e);
      if (msg.includes("derby_entries.participant_id")) return { ok: false, error: "already_submitted", lang: b.lang };
      if (!msg.includes("derby_entries.slot")) throw e;
      // Slot taken in the meantime; the next pass rebooks.
    }
  }
  return { ok: false, error: "no_slots" };
}

// ---------- votes and reports ----------

export type VoteResult =
  | { ok: true; entry: EntryRow }
  | { ok: false; error: "not_found" | "voting_closed" | "own_entry" | "too_many_requests" };

export async function castVote(
  db: D1Database,
  o: { entryId: string; voter: string; ipHash: string; now: number },
): Promise<VoteResult> {
  const e = await getEntry(db, o.entryId);
  if (!e || e.hidden_at !== null || e.publish_at > o.now) return { ok: false, error: "not_found" };
  if (e.contest_date !== contestDate(o.now)) return { ok: false, error: "voting_closed" };
  if (e.participant_id === o.voter) return { ok: false, error: "own_entry" };
  await db
    .prepare(
      `INSERT OR IGNORE INTO derby_votes (entry_id, voter_id, ip_hash, created_at)
       SELECT ?1, ?2, ?3, ?4
        WHERE (SELECT COUNT(*) FROM derby_votes WHERE entry_id = ?1 AND ip_hash = ?3) < ${MAX_VOTES_PER_IP_PER_ENTRY}`,
    )
    .bind(e.id, o.voter, o.ipHash, o.now)
    .run();
  const voted = await db
    .prepare("SELECT 1 FROM derby_votes WHERE entry_id = ? AND voter_id = ?")
    .bind(e.id, o.voter)
    .first();
  if (!voted) return { ok: false, error: "too_many_requests" };
  return { ok: true, entry: (await getEntry(db, e.id))! };
}

export async function reportEntry(
  db: D1Database,
  o: { entryId: string; reporter: string; ipHash: string; now: number },
): Promise<{ ok: true; hidden: boolean } | { ok: false; error: "not_found" }> {
  const e = await getEntry(db, o.entryId);
  if (!e || e.hidden_at !== null || e.publish_at > o.now) return { ok: false, error: "not_found" };
  await db
    .prepare("INSERT OR IGNORE INTO derby_reports (entry_id, reporter_id, ip_hash, created_at) VALUES (?, ?, ?, ?)")
    .bind(e.id, o.reporter, o.ipHash, o.now)
    .run();
  return { ok: true, hidden: (await getEntry(db, e.id))!.hidden_at !== null };
}
