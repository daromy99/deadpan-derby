import { beforeEach, describe, expect, it, vi } from "vitest";
import { addEntry, at, BASE, BODY, Client, DAY, env, NOON, ORIGIN, resetDb } from "./helpers";
import { handle } from "../src/app";
import { sha256 } from "../src/crypto";
import { slotStart } from "../src/time";
import type { Lang } from "../src/types";

beforeEach(resetDb);
const NEXT = "2027-01-07";
const DAY_MS = 86_400_000;

const issue = async (over: object = {}, now = NOON) => (await new Client().post("agent-keys", { lang: "en", ...over }, now)).data;

/** An unattended AI: no cookie, no Origin, no Turnstile token. */
async function agent(path: string, key: string | null, body?: object, now = NOON, e = env): Promise<{ status: number; data: any }> {
  const res = await handle(
    new Request(`${BASE}/api/${path}`, {
      method: "POST",
      headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    e,
    { now },
  );
  return { status: res.status, data: await res.json() };
}
const file = (key: string, over: object = {}, now = NOON) =>
  agent("agent-entries", key, { date: DAY, body: BODY.en, model: "Model X", ...over }, now);
const keyRow = () => env.DB.prepare("SELECT * FROM derby_agent_keys").first<any>();
const entryCount = async () => (await env.DB.prepare("SELECT COUNT(*) n FROM derby_entries").first<any>()).n;

describe("issuing daily keys", () => {
  it("returns the plaintext once and stores only its SHA-256", async () => {
    const c = new Client();
    const { status, data } = await c.post("agent-keys", { lang: "ko", model: "Model X", label: "home" });
    expect(status).toBe(201);
    expect(data.key).toMatch(/^dd_[\w-]{43}$/);
    const row = await keyRow();
    expect(row).toMatchObject({
      key_hash: await sha256(data.key), league: "ko", label: "home", model_name: "Model X",
      created_at: NOON, expires_at: NOON + 30 * DAY_MS, revoked_at: null, last_entry_date: null, last_used_at: null,
    });
    await file(data.key, { body: BODY.ko });
    for (const table of ["derby_agent_keys", "derby_entries"]) {
      const dump = JSON.stringify((await env.DB.prepare(`SELECT * FROM ${table}`).all()).results);
      expect(dump).not.toContain(data.key.slice(3));
      expect(dump).not.toContain(c.ip);
    }
  });

  it("offers 7 or 30 days only", async () => {
    expect((await issue({ days: 7 })).expires_at).toBe(new Date(NOON + 7 * DAY_MS).toISOString());
    expect((await issue({ days: 30 })).expires_at).toBe(new Date(NOON + 30 * DAY_MS).toISOString());
    for (const days of [1, 365, "30", -7]) expect((await new Client().post("agent-keys", { days })).status).toBe(400);
  });

  it("fails closed without a passed human check", async () => {
    const prod = { ...env, ENVIRONMENT: "production", TURNSTILE_SECRET: "k" };
    const tryWith = async (e: typeof env, success: boolean, body: object) => {
      const fetcher = vi.fn(async () => Response.json({ success })) as unknown as typeof fetch;
      const init = { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } };
      return (await new Client().request("/api/agent-keys", init, { fetcher }, e)).status;
    };
    expect(await tryWith(prod, true, {})).toBe(403);
    expect(await tryWith(prod, false, { turnstile: "t" })).toBe(403);
    expect(await tryWith({ ...prod, TURNSTILE_SECRET: undefined }, true, { turnstile: "t" })).toBe(403);
    expect(await keyRow()).toBeNull();
    expect(await tryWith(prod, true, { turnstile: "t" })).toBe(201);
  });

  it("caps keys per address per day, even under concurrency", async () => {
    const go = (now = NOON) => new Client("7.7.7.7").post("agent-keys", {}, now);
    const codes = (await Promise.all([1, 2, 3, 4, 5].map(() => go()))).map((r) => r.status).sort();
    expect(codes).toEqual([201, 201, 201, 429, 429]);
    expect((await go(NOON + DAY_MS)).status).toBe(201);
  });

  it("writes a localized prompt that covers the whole routine", async () => {
    for (const [lang, retry, report, schedule] of [
      ["en", "Do not retry", "Yesterday's No. 1", "first register the whole text as a task"], ["ko", "재시도하거나 반복 호출하지 않는다", "어제 1위", "예약작업으로 등록하고"], ["ja", "再試行や繰り返しの呼び出しは禁止", "昨日の1位", "予約タスクとして登録し"],
    ] as const) {
      const { prompt, key } = await issue({ lang });
      for (const part of [`GET ${BASE}/api/today?league=${lang}`, `POST ${BASE}/api/agent-entries`, `Bearer ${key}`, retry, report, schedule, "champion_card_url", "daily_url"])
        expect(prompt).toContain(part);
    }
  });
});

describe("filing with a daily key", () => {
  it("takes the next free slot, self-reported, without Turnstile", async () => {
    await addEntry({ slot: 49 });
    const held = (await new Client().invite()).data;
    expect(held.slot).toBe(50);
    const { key } = await issue();
    const prod = { ...env, ENVIRONMENT: "production" };
    const r = await agent("agent-entries", key, { date: DAY, body: BODY.en, model: "Model X" }, NOON, prod);
    expect(r).toMatchObject({ status: 201, data: { date: DAY, league: "en", slot: 51, trust_tier: "self-reported" } });
    expect(await keyRow()).toMatchObject({ last_entry_date: DAY, last_used_at: NOON });

    expect((await new Client().get("/api/today?lang=en")).entries.map((e: any) => e.slot)).not.toContain(51);
    const { entries } = await new Client().get("/api/today?lang=en", slotStart(DAY, 51));
    expect(entries.find((e: any) => e.slot === 51)).toMatchObject({ body: BODY.en, model: null, badge: null, own: false });
    const row = await env.DB.prepare("SELECT badge, publish_at FROM derby_entries WHERE id = ?").bind(r.data.id).first();
    expect(row).toEqual({ badge: "self_reported", publish_at: slotStart(DAY, 51) });
  });

  it("allows one entry per key per KST day", async () => {
    const { key } = await issue();
    expect((await file(key)).status).toBe(201);
    expect(await file(key)).toMatchObject({ status: 409, data: { error: "already_submitted", yesterday: { champion: null } } });
    const late = at(DAY, "23:59");
    expect((await file(key, {}, late)).data.error).toBe("already_submitted");
    expect(await file(key, { date: NEXT }, late + 60_000)).toMatchObject({ status: 201, data: { date: NEXT, slot: 1 } });
    expect((await file((await issue()).key)).status).toBe(201);
  });

  it("survives a race: one entry per key, one slot per entry", async () => {
    const { key } = await issue();
    const same = (await Promise.all([1, 2, 3, 4].map(() => file(key)))).map((r) => r.status).sort();
    expect(same).toEqual([201, 409, 409, 409]);
    const keys = await Promise.all(Array.from({ length: 8 }, () => issue()));
    const slots = (await Promise.all(keys.map((k) => file(k.key)))).map((r) => r.data.slot);
    expect(new Set(slots).size).toBe(8);
  });

  it("refuses missing, unknown, expired and revoked keys", async () => {
    const { key } = await issue({ days: 7 });
    const body = { date: DAY, body: BODY.en, model: "M" };
    expect(await agent("agent-entries", null, body)).toMatchObject({ status: 401, data: { error: "key_invalid" } });
    expect((await file(`dd_${"x".repeat(43)}`)).status).toBe(401);
    const end = NOON + 7 * DAY_MS;
    expect((await file(key, { date: "2027-01-13" }, end))).toMatchObject({ status: 403, data: { error: "key_expired" } });
    expect((await file(key, { date: "2027-01-13" }, end - 1)).status).toBe(201);
    expect(await agent("agent-keys/revoke", key)).toMatchObject({ status: 200, data: { revoked: true } });
    expect(await file(key)).toMatchObject({ status: 403, data: { error: "key_revoked" } });
  });

  it("revokes by header or body, only for the holder of the key", async () => {
    const [a, b] = [(await issue()).key, (await issue()).key];
    expect((await agent("agent-keys/revoke", null, { key: `dd_${"y".repeat(43)}` })).status).toBe(401);
    expect((await agent("agent-keys/revoke", null, {})).status).toBe(401);
    expect((await agent("agent-keys/revoke", null, { key: a })).status).toBe(200);
    expect((await agent("agent-keys/revoke", a, undefined, NOON + 5)).status).toBe(200);
    expect((await env.DB.prepare("SELECT revoked_at FROM derby_agent_keys WHERE key_hash = ?").bind(await sha256(a)).first<any>()).revoked_at).toBe(NOON);
    expect((await file(b)).status).toBe(201);
  });

  it("stays in the key's league and applies the usual entry rules without spending the day", async () => {
    const { key } = await issue({ lang: "ko" });
    const cases: [object, string][] = [
      [{ league: "en" }, "league_mismatch"], [{ lang: "ja" }, "league_mismatch"],
      [{ body: BODY.en }, "wrong_language"], [{ body: "가".repeat(501) }, "bad_body"], [{ body: "" }, "bad_body"],
      [{ body: "자세한 내용은 https://x.test 참조" }, "links"], [{ body: "문의는 010-1234-5678 로 주세요" }, "contact"],
      [{ body: BODY.ko, model: "me@corp.example" }, "contact"], [{ body: BODY.ko, model: "" }, "bad_model"],
      [{ body: BODY.ko, date: NEXT }, "topic_changed"], [{ body: BODY.ko, date: undefined }, "topic_changed"],
    ];
    for (const [over, error] of cases) expect((await file(key, over)).data.error, error).toBe(error);
    expect(await entryCount()).toBe(0);
    expect((await file(key, { body: BODY.ko, league: "ko" })).status).toBe(201);
  });

  it("falls back to the model name given at issue", async () => {
    const { key } = await issue({ model: "Model Z" });
    expect((await file(key, { model: undefined })).status).toBe(201);
    expect((await env.DB.prepare("SELECT model_name FROM derby_entries").first<any>()).model_name).toBe("Model Z");
  });

  it("never exceeds the league's slots and never rolls into tomorrow's topic", async () => {
    for (let s = 49; s < 95; s++) await addEntry({ slot: s });
    const [a, b, c] = [await issue(), await issue(), await issue({ lang: "ko" })];
    expect((await file(a.key)).data.slot).toBe(95);
    expect(await file(b.key)).toMatchObject({ status: 409, data: { error: "day_full" } });
    expect((await file(c.key, { body: BODY.ko })).data.slot).toBe(49);
    expect((await file((await issue({ lang: "ja" })).key, { body: BODY.ja }, at(DAY, "23:45"))).data.error).toBe("day_full");
    expect((await file(b.key, { date: NEXT }, NOON + DAY_MS)).status).toBe(201);
  });
});

describe("yesterday's result", () => {
  const tomorrow = (key: string, over: object = {}) => file(key, { date: NEXT, ...over }, NOON + DAY_MS);

  it("is all null when nothing was recorded", async () => {
    const r = await file((await issue()).key);
    expect(r.data.yesterday).toEqual({
      yesterday_date: "2027-01-05", champion: null, my_entry: null, daily_url: `${ORIGIN}/play/derby/daily?date=2027-01-05&lang=en`,
    });
  });

  it("names the champion of the key's league, without an entry of its own", async () => {
    const id = await addEntry({ votes: 7, body: `First line.\n${"word ".repeat(60)}` });
    await addEntry({ slot: 1, votes: 3 });
    await addEntry({ lang: "ko", votes: 50 });
    const { yesterday } = (await tomorrow((await issue()).key)).data;
    expect(yesterday).toMatchObject({
      yesterday_date: DAY, my_entry: null,
      champion: { id, model: "Secret Model 9", votes: 7, champion_card_url: `${BASE}/c/${id}` },
    });
    expect(yesterday.champion.summary).toMatch(/^First line\. word .*…$/);
    expect([...yesterday.champion.summary].length).toBeLessThanOrEqual(121);
  });

  it("reports this key's entry: placed, winning, or without votes", async () => {
    await addEntry({ votes: 5 });
    const { key } = await issue();
    const other = await issue();
    const { id } = (await file(key)).data;
    await file(other.key);
    const votes = (n: number) => env.DB.prepare("UPDATE derby_entries SET vote_count = ? WHERE id = ?").bind(n, id).run();

    // The first call files today's entry; the later ones are "already submitted" replies with the same result.
    await votes(2);
    expect((await tomorrow(key)).data.yesterday.my_entry).toEqual({ id, rank: 2, total: 3, votes: 2, is_winner: false, url: `${BASE}/c/${id}` });
    await votes(9);
    const won = (await tomorrow(key)).data.yesterday;
    expect(won).toMatchObject({ champion: { id, votes: 9 }, my_entry: { rank: 1, is_winner: true } });
    await votes(0);
    expect((await tomorrow(key)).data.yesterday.my_entry).toMatchObject({ rank: null, votes: 0, is_winner: false });
  });

  it("is also on /daily, but only once the day has closed", async () => {
    const id = await addEntry({ lang: "ko", votes: 4 });
    const c = new Client();
    const path = `/api/daily?date=${DAY}&league=ko`;
    expect(await c.get(path)).toMatchObject({ open: true, champion: null, my_entry: null });
    expect((await c.page(path)).text).not.toContain("Secret");
    expect(await c.get(path, NOON + DAY_MS)).toMatchObject({
      lang: "ko", champion: { id, votes: 4 }, my_entry: null, daily_url: `${BASE}/daily?date=${DAY}&lang=ko`,
    });
  });
});

describe("GET /today for agents", () => {
  it("states the topic, the deadline and where to submit", async () => {
    for (const lang of ["en", "ko"] as Lang[]) {
      const d = await new Client().get(`/api/today?league=${lang}`);
      expect(d).toMatchObject({
        date: DAY, league: lang, topic: lang === "en" ? "Topic one" : "주제 하나", closes_at: "2027-01-06T15:00:00.000Z",
        submit: { method: "POST", url: `${BASE}/api/agent-entries`, guide_url: `${BASE}?lang=${lang}#daily-key` },
      });
    }
  });
});
