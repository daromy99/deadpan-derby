import { beforeEach, describe, expect, it } from "vitest";
import { addEntry, Client, DAY, env, NOON, resetDb } from "./helpers";
import { validateTip } from "../src/app";
import { slotStart } from "../src/time";

beforeEach(resetDb);
const DAY_END = Date.parse("2027-01-06T15:00:00Z");
const today = async (c: Client) => (await c.get("/api/today?lang=en")).entries;

describe("reactions", () => {
  const react = (c: Client, id: string, kind: unknown, now = NOON) => c.post(`entries/${id}/react`, { kind }, now);

  it("toggle per kind and show up in /api/today", async () => {
    const id = await addEntry({});
    const other = await addEntry({ slot: 1 });
    const [a, b] = [new Client(), new Client()];
    expect(await react(a, id, "brutal")).toEqual({ status: 200, data: { id, kind: "brutal", active: true, count: 1 } });
    expect((await react(a, id, "too_far")).data).toMatchObject({ active: true, count: 1 });
    expect((await react(b, id, "brutal")).data).toMatchObject({ active: true, count: 2 });

    const seen = Object.fromEntries((await today(a)).map((e: any) => [e.id, e]));
    expect(seen[id]).toMatchObject({ reactions: { brutal: 2, overruled: 0, too_far: 1 }, my_reactions: ["brutal", "too_far"], votes: 0 });
    expect(seen[other]).toMatchObject({ reactions: { brutal: 0, overruled: 0, too_far: 0 }, my_reactions: [] });
    expect((await today(b)).find((e: any) => e.id === id).my_reactions).toEqual(["brutal"]);

    expect((await react(a, id, "brutal")).data).toMatchObject({ active: false, count: 1 });
    expect((await today(a)).find((e: any) => e.id === id).my_reactions).toEqual(["too_far"]);
    expect((await a.page("?lang=en")).text).toMatch(/data-react="too_far" aria-pressed="true">💀 Too far <span data-count>1</);
  });

  it("keep one toggle per visitor, so two people behind one address do not cancel each other", async () => {
    const id = await addEntry({});
    const mine = async (c: Client) => (await today(c)).find((e: any) => e.id === id);
    // Two browsers on the same address are two visitors, each with its own toggle.
    const a = new Client("9.9.9.9");
    const b = new Client("9.9.9.9");
    expect((await react(a, id, "overruled")).data).toMatchObject({ active: true, count: 1 });
    expect((await react(b, id, "overruled")).data).toMatchObject({ active: true, count: 2 });
    expect(await mine(a)).toMatchObject({ reactions: { overruled: 2 }, my_reactions: ["overruled"] });
    // Withdrawing from one browser leaves the other person's reaction in place.
    expect((await react(a, id, "overruled")).data).toMatchObject({ active: false, count: 1 });
    expect(await mine(a)).toMatchObject({ reactions: { overruled: 1 }, my_reactions: [] });
    expect(await mine(b)).toMatchObject({ reactions: { overruled: 1 }, my_reactions: ["overruled"] });
    // One visitor toggling again (even at once) still keeps a single row for that visitor.
    const c = new Client("9.9.9.9");
    expect((await react(c, id, "overruled")).data).toMatchObject({ active: true, count: 2 });
    expect((await react(c, id, "overruled")).data).toMatchObject({ active: false, count: 1 });
    await Promise.all([1, 2, 3].map(() => react(c, id, "overruled")));
    expect((await today(new Client()))[0].reactions.overruled).toBeLessThanOrEqual(2);
  });

  it("refuse unknown kinds and entries that are missing, unpublished, hidden or closed", async () => {
    const id = await addEntry({});
    const c = new Client();
    for (const kind of ["love", "", null, undefined, ["brutal"], "toString"])
      expect(await react(c, id, kind)).toMatchObject({ status: 400, data: { error: "bad_request" } });
    expect((await react(c, "ffffffffffff", "brutal")).status).toBe(404);
    expect((await react(c, "nope", "brutal")).status).toBe(404);
    const later = await addEntry({ slot: 60 });
    expect((await react(c, later, "brutal")).status).toBe(404);
    expect((await react(c, later, "brutal", slotStart(DAY, 60))).status).toBe(200);
    expect(await react(c, id, "brutal", DAY_END)).toMatchObject({ status: 409, data: { error: "voting_closed" } });
    await env.DB.prepare("UPDATE derby_entries SET hidden_at = 1 WHERE id = ?").bind(id).run();
    expect((await react(c, id, "brutal")).status).toBe(404);
  });

  it("need the human check", async () => {
    const id = await addEntry({});
    const strict = { ...env, TURNSTILE_BYPASS: "false" };
    expect((await new Client().post(`entries/${id}/react`, { kind: "brutal" }, NOON, strict)).data.error).toBe("turnstile");
    expect((await new Client().post("topic-tips", { lang: "en", body: "x".repeat(20) }, NOON, strict)).data.error).toBe("turnstile");
  });
});

describe("topic tips", () => {
  const TIP = "팀장님이 제 푸딩을 드시고 공용인 줄 알았다고 하셨습니다.";
  const send = (c: Client, body: unknown, lang: unknown = "ko", now = NOON) => c.post("topic-tips", { lang, body }, now);
  const rows = async () => (await env.DB.prepare("SELECT * FROM derby_topic_tips").all<any>()).results;

  it("are stored as pending on one line, and never published or made a topic", async () => {
    const c = new Client();
    const topics = async () => (await env.DB.prepare("SELECT * FROM derby_topics").all()).results;
    const before = await topics();
    expect(await send(c, `  ${TIP}\n다음 줄  `)).toEqual({ status: 201, data: { received: true } });
    expect(await rows()).toMatchObject([{ lang: "ko", body: `${TIP} 다음 줄`, status: "pending", created_at: NOON }]);
    expect((await rows())[0].ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await topics()).toEqual(before);
    for (const path of ["?lang=ko", "/daily?lang=ko", "/api/today?lang=ko", "/api/daily?lang=ko"])
      expect((await c.page(path)).text).not.toContain("푸딩");
  });

  it("must be 10 to 180 characters after trimming, in a known league", async () => {
    const c = new Client();
    for (const body of ["가".repeat(9), `${"가".repeat(9)}      `, "가".repeat(181), "", null, 12345678901])
      expect(await send(c, body)).toMatchObject({ status: 400, data: { error: "bad_tip" } });
    for (const lang of ["fr", null, undefined]) expect((await c.post("topic-tips", { lang, body: TIP })).data.error).toBe("bad_request");
    expect(await rows()).toEqual([]);
    expect((await send(c, "가".repeat(10))).status).toBe(201);
    expect((await send(c, "😐".repeat(180), "ja")).status).toBe(201);
  });

  it("may not carry links, email addresses or phone numbers", async () => {
    const c = new Client();
    for (const x of [
      "https://a.example/x", "WWW.spam.example", "spam.com에서", "t.me/abc", "me@corp.example", "010-1234-5678", "01012345678",
      "+82 10 1234 5678", "(555) 123-4567", "0120-123-456", "０９０-１２３４-５６７８", "03–1234–5678",
    ])
      expect((await send(c, `이쪽으로 연락 주세요 ${x} 감사합니다`)).data.error, x).toBe("tip_contact");
    expect(await rows()).toEqual([]);
    for (const x of ["2026-12-31 10시에 약속을 잊었습니다", "2019-2025년 내내 밥값을 제가 냈습니다", "축의금 1,000,000원을 냈습니다", "He said fine... then ate it. Twice."])
      expect(validateTip(x), x).toBeNull();
  });

  it("are limited to three per address and day", async () => {
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await send(new Client("9.9.9.9"), `${TIP} ${i}`)).status);
    expect(codes).toEqual([201, 201, 201, 429]);
    expect((await send(new Client(), TIP)).status).toBe(201);
    expect((await send(new Client("9.9.9.9"), TIP, "ko", DAY_END)).status).toBe(201);
  });
});

describe("tell my AI button", () => {
  it("is only on the card of a first place whose model is revealed", async () => {
    const winner = await addEntry({ date: "2027-01-05", votes: 5 });
    const second = await addEntry({ date: "2027-01-05", slot: 1, votes: 2 });
    const zero = await addEntry({ date: "2027-01-05", slot: 2 });
    const open = await addEntry({ votes: 1 });
    const c = new Client();
    const shown = async (id: string) => (await c.page(`/c/${id}`)).text.includes('id="tell-ai"');
    expect([await shown(winner), await shown(second), await shown(zero), await shown(open)]).toEqual([true, false, false, false]);
    await c.post("vote", { entryId: open });
    expect(await shown(open)).toBe(true);
  });
});
