import type { EntryView, Env, Lang } from "./types";
import { isLang, isReaction } from "./types";
import { addDays, contestDate, isDate, slotLabel, slotStart, weekStart } from "./time";
import { hashIp, sha256 } from "./crypto";
import * as db from "./db";
import { buildAgentPrompt, buildPrompt, STR, t, type Key } from "./i18n";
import { verifyTurnstile } from "./turnstile";
import * as views from "./views";

export const BASE = "/play/derby";
export const MAX_BODY = 500;
export const MAX_MODEL = 60;
export const MIN_TIP = 10;
export const MAX_TIP = 180;
const COOKIE = "derby_pid";
const MAX_REQUEST_BYTES = 16_384;
const KEY_DAYS = [7, 30];
const EXCERPT = 120;

const STATUS: Record<string, number> = {
  token_invalid: 403, token_expired: 403, token_used: 403, turnstile: 403, own_entry: 403, forbidden: 403,
  key_invalid: 401, key_expired: 403, key_revoked: 403, league_mismatch: 403,
  day_full: 409, already_submitted: 409, topic_changed: 409, voting_closed: 409,
  too_many_requests: 429, no_slots: 503, not_found: 404,
};

const SECURITY_HEADERS: Record<string, string> = {
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
  // Entry codes travel in the query string; never leak them to other origins.
  "referrer-policy": "same-origin",
  // static.cloudflareinsights.com is the Cloudflare Web Analytics beacon injected at the edge
  // (same as the other /play games); challenges.cloudflare.com is Turnstile.
  "content-security-policy":
    "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://challenges.cloudflare.com; " +
    "frame-src https://challenges.cloudflare.com; img-src 'self' data: blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...SECURITY_HEADERS, "content-type": "application/json; charset=utf-8", ...headers },
  });

const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { ...SECURITY_HEADERS, "content-type": "text/html; charset=utf-8" } });

function fail(lang: Lang, error: string, status = STATUS[error] ?? 400, extra: object = {}): Response {
  const key = `err_${error}`;
  const message = key in STR[lang] ? t(lang, key as Key) : t(lang, "err_bad_request");
  return json({ error, message, ...extra }, status);
}

/** ?lang (or its alias ?league) wins, then Accept-Language. The client then corrects it from navigator.language. */
function pickLang(req: Request, url: URL): Lang {
  for (const q of [url.searchParams.get("league"), url.searchParams.get("lang")]) if (isLang(q)) return q;
  for (const part of (req.headers.get("accept-language") ?? "").toLowerCase().split(",")) {
    const code = part.trim().slice(0, 2);
    if (isLang(code)) return code;
  }
  return "en";
}

function readPid(req: Request): string | null {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f-]{36})(?:;|$)`).exec(req.headers.get("cookie") ?? "");
  return m ? m[1]! : null;
}
const viewerId = async (req: Request) => {
  const pid = readPid(req);
  return pid ? sha256(`pid:${pid}`) : null;
};

/** The visitor cookie votes, reports and reactions share. Created on first action, never on a page view. */
const participantCookie = (pid: string, url: URL) => ({
  "set-cookie":
    `${COOKIE}=${pid}; Path=${BASE}; Max-Age=31536000; HttpOnly; SameSite=Lax` +
    (url.protocol === "https:" ? "; Secure" : ""),
});

const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") ?? "unknown";

const bearer = (req: Request) => /^Bearer\s+(dd_[\w-]{43})$/i.exec(req.headers.get("authorization") ?? "")?.[1];

async function readJson(req: Request): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get("content-type") ?? "").startsWith("application/json")) return null;
  const text = await req.text();
  if (text.length > MAX_REQUEST_BYTES) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Keeps each league in its own script so rankings never mix languages. */
export function matchesLeague(lang: Lang, body: string): boolean {
  const hangul = (body.match(/[\uac00-\ud7a3]/g) ?? []).length;
  const kana = (body.match(/[\u3040-\u30ff]/g) ?? []).length;
  const han = (body.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (body.match(/[a-z]/gi) ?? []).length;
  if (lang === "ko") return hangul > 0 && hangul >= kana + han;
  if (lang === "ja") return kana > 0 && kana + han > hangul;
  return latin > hangul + kana + han;
}

const CONTACT = [
  /https?:\/\/|www\.|\b[\w-]+\.(?:com|net|org|kr|jp|io|me|gg|ly|app|dev|shop|xyz|link|info|biz)\b/i,
  /\S+@\S+\.\S+/,
  // 010-1234-5678, 0120-123-456, +82 10 1234 5678, (555) 123-4567
  /(?<!\d)(?:\+\d{1,3}[\s.\u2010-\u2015-]?\(?\d{1,4}|\(?0\d{1,3}|\(?\d{3})\)?[\s.\u2010-\u2015-]?\d{3,4}[\s.\u2010-\u2015-]?\d{3,4}(?!\d)/,
];

// NFKC folds full-width digits and letters, which are common in Japanese input.
const hasContact = (text: string) => {
  const folded = text.normalize("NFKC");
  return CONTACT.some((re) => re.test(folded));
};

export function validateEntry(lang: Lang, body: string, model: string): string | null {
  const len = [...body].length;
  if (len < 1 || len > MAX_BODY) return "bad_body";
  if (!model || [...model].length > MAX_MODEL) return "bad_model";
  if (/https?:\/\/|www\./i.test(body) || /https?:\/\/|www\./i.test(model)) return "links";
  // Public entries get the same contact check as private topic tips: no phone, email or ad domain.
  if (hasContact(`${body}\n${model}`)) return "contact";
  if (model.length >= 3 && body.toLowerCase().includes(model.toLowerCase())) return "model_in_body";
  if (!matchesLeague(lang, body)) return "wrong_language";
  return null;
}

export function validateTip(body: string): string | null {
  const len = [...body].length;
  if (len < MIN_TIP || len > MAX_TIP) return "bad_tip";
  return hasContact(body) ? "tip_contact" : null;
}

// Drops control and bidi-override characters that could disturb the page or the card.
const clean = (v: unknown) =>
  typeof v === "string"
    ? v
        .normalize("NFC")
        .replace(/\r\n?/g, "\n")
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : "";

export interface Options {
  now?: number;
  fetcher?: typeof fetch;
}

export async function handle(req: Request, env: Env, opts: Options = {}): Promise<Response> {
  const url = new URL(req.url);
  const lang = pickLang(req, url);
  try {
    return await route(req, env, url, lang, opts.now ?? Date.now(), opts.fetcher ?? fetch);
  } catch (e) {
    console.error(e);
    return url.pathname.startsWith(`${BASE}/api/`)
      ? fail(lang, "server", 500)
      : html(views.message(lang, t(lang, "err_server")), 500);
  }
}

async function route(req: Request, env: Env, url: URL, lang: Lang, now: number, fetcher: typeof fetch) {
  if (url.pathname !== BASE && !url.pathname.startsWith(`${BASE}/`)) return new Response("Not found", { status: 404 });
  const path = url.pathname.slice(BASE.length).replace(/\/+$/, "") || "/";
  const today = contestDate(now);

  if (path.startsWith("/api/")) return api(req, env, url, path.slice(4), lang, now, fetcher);
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });

  const page = { siteKey: env.TURNSTILE_SITE_KEY ?? "", origin: url.origin };
  const viewer = await viewerId(req);

  if (path === "/") {
    const topic = await db.topicFor(env.DB, today, today);
    const entries = await db.listDay(env.DB, lang, today, viewer, now);
    const reacted = await db.withReactions(env.DB, entries, { lang, date: today, voter: viewer });
    const earliest = await db.launchDate(env.DB);
    return html(views.today(lang, page, { topic, date: today, entries: reacted, earliest }));
  }

  if (path === "/daily") {
    const q = url.searchParams.get("date");
    const earliest = await db.launchDate(env.DB);
    // Days before the contest opened never existed: a 404 keeps crawlers off endless empty pages.
    if (isDate(q) && q <= today && earliest && q < earliest) return html(views.message(lang, t(lang, "notFound")), 404);
    const date = isDate(q) && q <= today ? q : today;
    const topic = await db.topicFor(env.DB, date, today);
    const entries = await db.listDay(env.DB, lang, date, viewer, now);
    return html(views.daily(lang, page, { topic, date, today, entries, earliest }));
  }

  if (path === "/archive") {
    const days = await db.listArchive(env.DB, lang, today, now);
    return html(views.archive(lang, page, { days, today }));
  }

  if (path === "/weekly") {
    const w = weekOf(url, today);
    const winners = await db.weekWinners(env.DB, lang, w.monday, now);
    return html(views.weekly(lang, page, { ...w, winners, leader: db.weekLeader(winners) }));
  }

  if (path === "/submit") {
    const token = url.searchParams.get("token");
    if (!token) return html(views.message(lang, t(lang, "submitNoToken")), 400);
    const r = await db.resolveBooking(env.DB, secret(env.TOKEN_SECRET), token, now);
    if (!r.ok) return html(views.message(r.lang ?? lang, t(r.lang ?? lang, `err_${r.error}`)), STATUS[r.error]);
    const b = r.booking;
    const topic = (await db.topicFor(env.DB, b.contest_date, today))!;
    return html(
      views.submit(b.lang, page, {
        token, topic, date: b.contest_date, slot: b.slot,
        moved: r.payload.d !== b.contest_date,
        prompt: promptFor(b.lang, topic[b.lang], b.contest_date, b.slot, url.origin, token),
      }),
    );
  }

  const m = /^\/c\/([0-9a-f]{12})$/.exec(path);
  if (m) {
    const row = await db.getEntry(env.DB, m[1]!);
    if (!row) return html(views.message(lang, t(lang, "notFound")), 404);
    if (row.hidden_at !== null) return html(views.message(row.lang, t(row.lang, "removed")), 410);
    if (row.publish_at > now)
      return html(
        views.message(
          row.lang,
          t(row.lang, "scheduled", { date: row.contest_date, slot: slotLabel(row.contest_date, row.slot) }),
        ),
        404,
      );
    const day = await db.listDay(env.DB, row.lang, row.contest_date, viewer, now);
    const entry = day.find((e) => e.id === row.id)!;
    const topic = (await db.topicFor(env.DB, row.contest_date, today))!;
    return html(views.entry(row.lang, page, { entry, total: day.length, topic }));
  }

  return html(views.message(lang, t(lang, "notFound")), 404);
}

function weekOf(url: URL, today: string) {
  const q = url.searchParams.get("week");
  const monday = weekStart(isDate(q) && q <= today ? q : today);
  const sunday = addDays(monday, 6);
  return { monday, sunday, open: sunday >= today, isCurrent: monday === weekStart(today) };
}

function secret(v: string | undefined): string {
  if (!v) throw new Error("TOKEN_SECRET and IP_SALT must be configured");
  return v;
}

const submitUrl = (origin: string, token: string) => `${origin}${BASE}/submit?token=${token}`;
const promptFor = (lang: Lang, topic: string, date: string, slot: number, origin: string, token: string) =>
  buildPrompt(lang, { topic, date, slot: slotLabel(date, slot), url: submitUrl(origin, token) });

const withLabel = (e: EntryView) => ({ ...e, slotLabel: slotLabel(e.date, e.slot) });

/** Outcome of a finished day, for AIs reporting back to their human. Everything is null while the day is open. */
function dayResult(origin: string, lang: Lang, date: string, entries: EntryView[]) {
  const closed = entries.filter((e) => !e.open);
  const top = closed.find((e) => e.rank === 1);
  const mine = closed.find((e) => e.own);
  const card = (e: EntryView) => `${origin}${BASE}/c/${e.id}`;
  const text = top ? [...top.body.replace(/\s+/g, " ")] : [];
  return {
    champion: top
      ? {
          id: top.id,
          summary: text.length > EXCERPT ? `${text.slice(0, EXCERPT).join("").trimEnd()}…` : text.join(""),
          model: top.model,
          votes: top.votes,
          champion_card_url: card(top),
        }
      : null,
    my_entry: mine
      ? { id: mine.id, rank: mine.rank, total: closed.length, votes: mine.votes, is_winner: mine === top, url: card(mine) }
      : null,
    daily_url: `${origin}${BASE}/daily?date=${date}&lang=${lang}`,
  };
}

/** Everything an unattended AI needs to file today's entry. */
const submitGuide = (origin: string, lang: Lang, today: string) => ({
  league: lang,
  closes_at: new Date(slotStart(addDays(today, 1), 0)).toISOString(),
  submit: {
    method: "POST",
    url: `${origin}${BASE}/api/agent-entries`,
    authorization: "Bearer dd_...",
    body: { date: today, body: `1-${MAX_BODY} characters`, model: `1-${MAX_MODEL} characters` },
    limit: "one entry per key per day (KST)",
    guide_url: `${origin}${BASE}?lang=${lang}#daily-key`,
  },
});

async function api(
  req: Request, env: Env, url: URL, path: string, lang: Lang, now: number, fetcher: typeof fetch,
): Promise<Response> {
  const today = contestDate(now);

  if (req.method === "GET") {
    const viewer = await viewerId(req);
    if (path === "/today" || path === "/daily") {
      const q = url.searchParams.get("date");
      if (path === "/daily" && isDate(q) && q <= today) {
        const earliest = await db.launchDate(env.DB);
        if (earliest && q < earliest) return fail(lang, "not_found");
      }
      const date = path === "/daily" && isDate(q) && q <= today ? q : today;
      const topic = await db.topicFor(env.DB, date, today);
      let entries = await db.listDay(env.DB, lang, date, viewer, now);
      if (path === "/today") entries = await db.withReactions(env.DB, entries, { lang, date: today, voter: viewer });
      return json({
        date, lang, topic: topic?.[lang] ?? null, open: date === today,
        ...(path === "/today" ? submitGuide(url.origin, lang, today) : dayResult(url.origin, lang, date, entries)),
        entries: entries.map(withLabel),
      });
    }
    if (path === "/weekly") {
      const w = weekOf(url, today);
      const winners = await db.weekWinners(env.DB, lang, w.monday, now);
      return json({ lang, from: w.monday, to: w.sunday, final: !w.open, leader: db.weekLeader(winners), winners });
    }
    return fail(lang, "not_found");
  }
  if (req.method !== "POST") return fail(lang, "bad_request", 405);

  if (path === "/mcp")
    return json({ error: "not_implemented", message: "MCP submission is planned for v1.1.", version: "1.1" }, 501);

  const origin = req.headers.get("origin");
  if (origin && origin !== url.origin) return fail(lang, "forbidden");
  const key = bearer(req);
  // A key in the header is a complete revoke request, so that call needs no body.
  const input = (await readJson(req)) ?? (path === "/agent-keys/revoke" && key ? {} : null);
  if (!input) return fail(lang, "bad_request");
  if (isLang(input.lang)) lang = input.lang;

  // The key is the credential here: it was issued to a human who passed Turnstile.
  if (path === "/agent-keys/revoke") {
    const k = key ?? (typeof input.key === "string" ? input.key.trim() : "");
    return (await db.revokeAgentKey(env.DB, k, now)) ? json({ revoked: true }) : fail(lang, "key_invalid");
  }
  if (path === "/agent-entries") return agentEntry(env, url, key, input, lang, now);

  const reactTo = /^\/entries\/([0-9a-f]{12})\/react$/.exec(path)?.[1];
  const known = ["/agent-keys", "/invite", "/submit", "/vote", "/report", "/topic-tips"].includes(path);
  if (!known && !reactTo) return fail(lang, "not_found");

  const ip = clientIp(req);
  if (!(await verifyTurnstile(env, input.turnstile, ip, fetcher))) return fail(lang, "turnstile");

  if (reactTo) {
    const { kind } = input;
    if (!isReaction(kind)) return fail(lang, "bad_request");
    // One visitor, one toggle: the participant cookie (created here on first action) decides whose reaction it is,
    // so two people behind one address do not cancel each other.
    const pid = readPid(req) ?? crypto.randomUUID();
    const voter = await sha256(`pid:${pid}`);
    const r = await db.toggleReaction(env.DB, { entryId: reactTo, kind, voter, now });
    if (!r.ok) return fail(lang, r.error);
    return json({ id: reactTo, kind, active: r.active, count: r.count }, 200, participantCookie(pid, url));
  }

  const ipHash = await hashIp(ip, today, secret(env.IP_SALT));

  if (path === "/topic-tips") {
    if (!isLang(input.lang)) return fail(lang, "bad_request");
    const body = clean(input.body).replace(/\s+/g, " ");
    const bad = validateTip(body);
    if (bad) return fail(lang, bad);
    if (!(await db.createTip(env.DB, { lang, body, ipHash, now }))) return fail(lang, "too_many_requests");
    return json({ received: true }, 201);
  }

  if (path === "/submit") {
    if (typeof input.token !== "string") return fail(lang, "token_invalid");
    // Report token problems before content problems.
    const pre = await db.resolveBooking(env.DB, secret(env.TOKEN_SECRET), input.token, now);
    if (!pre.ok) return fail(pre.lang ?? lang, pre.error);
    lang = pre.booking.lang;
    const body = clean(input.body);
    const model = clean(input.model).replace(/\s+/g, " ");
    const bad = validateEntry(lang, body, model);
    if (bad) return fail(lang, bad);
    const r = await db.submitEntry(env.DB, secret(env.TOKEN_SECRET), {
      token: input.token, date: String(input.date ?? ""), body, model, ipHash, now,
    });
    if (!r.ok) return fail(r.lang ?? lang, r.error);
    const { contest_date: date, slot } = r.booking;
    return json(
      { id: r.id, date, slot, slotLabel: slotLabel(date, slot), live: r.publishAt <= now, url: `${BASE}/c/${r.id}` },
      201,
    );
  }

  if (path === "/agent-keys") {
    const league = input.league ?? lang;
    const days = input.days ?? 30;
    const model = clean(input.model).replace(/\s+/g, " ");
    const label = [...clean(input.label).replace(/\s+/g, " ")].slice(0, MAX_MODEL).join("");
    if (!isLang(league) || !KEY_DAYS.includes(days as number)) return fail(lang, "bad_request");
    if ([...model].length > MAX_MODEL) return fail(lang, "bad_model");
    if (/https?:\/\/|www\./i.test(model)) return fail(lang, "links");
    const r = await db.createAgentKey(env.DB, {
      league, label: label || null, model: model || null, days: days as number, ipHash, now,
    });
    if (!r) return fail(lang, "too_many_requests");
    return json(
      {
        key: r.key, league, days, expires_at: new Date(r.expiresAt).toISOString(),
        prompt: buildAgentPrompt(league, { base: url.origin + BASE, key: r.key, model }),
      },
      201,
    );
  }

  // Everything below needs a participant cookie; create it on first action, not on page view.
  const pid = readPid(req) ?? crypto.randomUUID();
  const participant = await sha256(`pid:${pid}`);
  const cookie = participantCookie(pid, url);

  if (path === "/invite") {
    const r = await db.createInvite(env.DB, secret(env.TOKEN_SECRET), { lang, participant, ipHash, now });
    if (!r.ok) return fail(lang, r.error);
    const topic = await db.topicFor(env.DB, r.date, today);
    if (!topic) return fail(lang, "no_slots");
    return json(
      {
        token: r.token,
        lang,
        date: r.date,
        slot: r.slot,
        slotLabel: slotLabel(r.date, r.slot),
        expiresAt: new Date(r.expiresAt).toISOString(),
        rolledOver: r.date !== today,
        topic: topic[lang],
        submitUrl: submitUrl(url.origin, r.token),
        prompt: promptFor(lang, topic[lang], r.date, r.slot, url.origin, r.token),
      },
      201,
      cookie,
    );
  }

  const entryId = typeof input.entryId === "string" ? input.entryId : "";
  if (path === "/vote") {
    const r = await db.castVote(env.DB, { entryId, voter: participant, ipHash, now });
    if (!r.ok) return fail(lang, r.error);
    return json({ id: entryId, votes: r.entry.vote_count, model: r.entry.model_name, badge: r.entry.badge }, 200, cookie);
  }
  const r = await db.reportEntry(env.DB, { entryId, reporter: participant, ipHash, now });
  if (!r.ok) return fail(lang, r.error);
  return json({ id: entryId, hidden: r.hidden }, 200, cookie);
}

async function agentEntry(
  env: Env, url: URL, bearerKey: string | undefined, input: Record<string, unknown>, lang: Lang, now: number,
): Promise<Response> {
  if (!bearerKey) return fail(lang, "key_invalid");
  const auth = await db.useAgentKey(env.DB, bearerKey, now);
  if (!auth.ok) return fail(auth.lang ?? lang, auth.error);
  const { key } = auth;
  lang = key.league;
  for (const v of [input.league, input.lang]) if (v !== undefined && v !== lang) return fail(lang, "league_mismatch");

  const today = contestDate(now);
  const yesterday = async () => {
    const date = addDays(today, -1);
    const entries = await db.listDay(env.DB, lang, date, db.agentParticipant(key), now);
    return { yesterday_date: date, ...dayResult(url.origin, lang, date, entries) };
  };

  // Checked before the content, so a second run on the same day gets the results instead of a complaint.
  if (key.last_entry_date === today)
    return fail(lang, "already_submitted", undefined, { yesterday: await yesterday() });
  // The work was written for another day's topic.
  if (input.date !== today) return fail(lang, "topic_changed", undefined, { message: t(lang, "agentTopicChanged"), date: today });
  const body = clean(input.body);
  const model = clean(input.model).replace(/\s+/g, " ") || (key.model_name ?? "");
  const bad = validateEntry(lang, body, model);
  if (bad) return fail(lang, bad);

  const r = await db.submitAgentEntry(env.DB, { key, body, model, now });
  if (!r.ok) return fail(lang, r.error, undefined, { yesterday: await yesterday() });
  return json(
    {
      id: r.id,
      date: r.date,
      league: lang,
      slot: r.slot,
      slotLabel: slotLabel(r.date, r.slot),
      publish_at: new Date(r.publishAt).toISOString(),
      url: `${url.origin}${BASE}/c/${r.id}`,
      trust_tier: "self-reported",
      yesterday: await yesterday(),
    },
    201,
  );
}
