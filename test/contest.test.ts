import { beforeEach, describe, expect, it } from "vitest";
import { addEntry, at, BASE, BODY, Client, DAY, env, NOON, ORIGIN, resetDb } from "./helpers";
import { handle } from "../src/app";
import { slotStart } from "../src/time";

beforeEach(resetDb);
const NEXT = "2027-01-07";

describe("leagues", () => {
  it("never mix languages in lists, rankings or weekly results", async () => {
    const c = new Client();
    for (const lang of ["en", "ko", "ja"] as const) {
      await addEntry({ lang, votes: 2 });
      await addEntry({ lang, date: "2027-01-05", votes: 3 });
    }
    for (const lang of ["en", "ko", "ja"] as const) {
      const today = await c.get(`/api/today?lang=${lang}`);
      expect(today.entries.map((e: any) => e.lang)).toEqual([lang]);
      expect((await c.get(`/api/daily?lang=${lang}&date=2027-01-05`)).entries.map((e: any) => e.body)).toEqual([BODY[lang]]);
      expect((await c.get(`/api/weekly?lang=${lang}`)).winners.map((e: any) => e.lang)).toEqual([lang]);
      const html = (await c.page(`/daily?lang=${lang}`)).text;
      for (const other of ["en", "ko", "ja"] as const) expect(html.includes(BODY[other])).toBe(other === lang);
    }
  });

  it("have independent slots but share one topic", async () => {
    const en = (await new Client().invite("en")).data;
    const ko = (await new Client().invite("ko")).data;
    expect(ko.slot).toBe(en.slot);
    expect([en.topic, ko.topic]).toEqual(["Topic one", "주제 하나"]);
    expect((await env.DB.prepare("SELECT COUNT(*) n FROM derby_daily_topic").first<{ n: number }>())!.n).toBe(1);
  });

  it("follow ?lang, then Accept-Language, then English", async () => {
    const lang = async (path: string, al?: string) =>
      /<html lang="(\w+)"/.exec(await (await new Client().request(path, { headers: al ? { "accept-language": al } : {} })).text())![1];
    expect(await lang("?lang=ja", "ko-KR")).toBe("ja");
    expect(await lang("", "ko-KR,ko;q=0.9")).toBe("ko");
    expect(await lang("", "fr-FR")).toBe("en");
    expect(await lang("")).toBe("en");
  });

  it("reject entries in another language without spending the code", async () => {
    const c = new Client();
    const inv = (await c.invite("ko")).data;
    const bad = await c.submit(inv, NOON, { body: BODY.en });
    expect([bad.status, bad.data.error]).toEqual([400, "wrong_language"]);
    expect((await c.submit(inv)).status).toBe(201);
  });
});

describe("topics", () => {
  it("rotate through the whole bank before repeating", async () => {
    const seen = [];
    for (const d of ["06", "07", "08", "09"])
      seen.push((await new Client().get("/api/today?lang=en", at(`2027-01-${d}`, "12:00"))).topic);
    expect(seen).toEqual(["Topic one", "Topic two", "Topic three", "Topic one"]);
  });
  it("change at midnight KST", async () => {
    const c = new Client();
    const before = await c.get("/api/today?lang=en", Date.parse("2027-01-06T14:59:59Z"));
    const after = await c.get("/api/today?lang=en", Date.parse("2027-01-06T15:00:00Z"));
    expect([before.date, after.date]).toEqual(["2027-01-06", "2027-01-07"]);
    expect(before.topic).not.toBe(after.topic);
  });
});

describe("blind voting", () => {
  it("hides model and badge until this viewer votes", async () => {
    const id = await addEntry({ votes: 1 });
    const other = await addEntry({ slot: 1, votes: 1, model: "Another Secret" });
    const c = new Client();
    for (const path of ["?lang=en", "/daily?lang=en", `/c/${id}`, "/api/today?lang=en"]) {
      const { text } = await c.page(path);
      expect(text).toContain(BODY.en);
      expect(text).not.toContain("Secret");
      expect(text).not.toMatch(/"badge":"house"|<span class="model">/);
    }
    const v = await c.post("vote", { entryId: id });
    expect(v).toMatchObject({ status: 200, data: { votes: 2, model: "Secret Model 9", badge: "house" } });

    const { entries } = await c.get("/api/today?lang=en");
    expect(entries.find((e: any) => e.id === id)).toMatchObject({ revealed: true, voted: true, model: "Secret Model 9" });
    expect(entries.find((e: any) => e.id === other)).toMatchObject({ revealed: false, model: null, badge: null });
    expect((await new Client().page("/api/today?lang=en")).text).not.toContain("Secret");
  });

  it("reveals everything once the day closes, and closes voting", async () => {
    const id = await addEntry({});
    const c = new Client();
    const last = Date.parse("2027-01-06T14:59:59Z");
    expect((await c.get(`/api/daily?lang=en&date=${DAY}`, last)).entries[0].model).toBeNull();
    expect((await c.get(`/api/daily?lang=en&date=${DAY}`, last + 1000)).entries[0]).toMatchObject({ model: "Secret Model 9", badge: "house" });
    expect((await c.post("vote", { entryId: id }, last + 1000)).data.error).toBe("voting_closed");
    expect((await c.post("vote", { entryId: id }, last)).status).toBe(200);
  });

  it("counts one vote per participant and has no downvote or unvote", async () => {
    const id = await addEntry({});
    const c = new Client();
    await c.post("vote", { entryId: id });
    expect((await c.post("vote", { entryId: id })).data.votes).toBe(1);
    expect((await c.post("downvote", { entryId: id })).status).toBe(404);
  });

  it("caps votes per entry from one address", async () => {
    const id = await addEntry({});
    const codes = [];
    for (let i = 0; i < 6; i++) codes.push((await new Client("9.9.9.9").post("vote", { entryId: id })).status);
    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });

  it("does not list or accept votes for entries before their slot", async () => {
    const id = await addEntry({ slot: 60 });
    const c = new Client();
    expect((await c.get("/api/today?lang=en")).entries).toEqual([]);
    expect((await c.post("vote", { entryId: id })).status).toBe(404);
    const p = await c.page(`/c/${id}`);
    expect(p.status).toBe(404);
    expect(p.text).not.toContain(BODY.en);
    expect((await c.get("/api/today?lang=en", slotStart(DAY, 60))).entries).toHaveLength(1);
  });
});

describe("entry codes", () => {
  it("issue the next slot, a localized prompt and a 24h expiry", async () => {
    for (const [lang, word] of [["en", "contestant"], ["ko", "참가자다"], ["ja", "出場者です"]] as const) {
      const { status, data } = await new Client().invite(lang);
      expect(status).toBe(201);
      expect(data).toMatchObject({ date: DAY, slot: 49, rolledOver: false, lang });
      expect(Date.parse(data.expiresAt)).toBe(NOON + 86_400_000);
      expect(data.prompt).toContain(word);
      expect(data.prompt).toContain(data.topic);
      expect(data.prompt).toContain(data.submitUrl);
      expect(data.submitUrl).toBe(`${BASE}/submit?token=${data.token}`);
      expect((await new Client().page(`/submit?token=${data.token}`)).status).toBe(200);
    }
  });

  it("store only a hash, and return the same code when pressed twice", async () => {
    const c = new Client();
    const a = (await c.invite()).data;
    expect((await c.invite()).data.token).toBe(a.token);
    const rows = (await env.DB.prepare("SELECT * FROM derby_invite_tokens").all()).results;
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(a.token);
    expect(JSON.stringify(rows)).not.toContain(c.ip);
  });

  it("work exactly once", async () => {
    const c = new Client();
    const inv = (await c.invite()).data;
    expect((await c.submit(inv)).status).toBe(201);
    const row = await env.DB.prepare("SELECT used_at, entry_id FROM derby_invite_tokens").first<any>();
    expect(row.used_at).toBe(NOON);
    expect(row.entry_id).toMatch(/^[0-9a-f]{12}$/);
    for (const who of [c, new Client()]) {
      const again = await who.submit(inv, NOON + 1000);
      expect([again.status, again.data.error]).toEqual([403, "token_used"]);
    }
    expect((await c.page(`/submit?token=${inv.token}`)).status).toBe(403);
  });

  it("survive a race: simultaneous submissions create one entry", async () => {
    const c = new Client();
    const inv = (await c.invite()).data;
    const codes = (await Promise.all([1, 2, 3, 4].map(() => c.submit(inv)))).map((r) => r.status).sort();
    expect(codes).toEqual([201, 403, 403, 403]);
    expect((await env.DB.prepare("SELECT COUNT(*) n FROM derby_entries").first<any>()).n).toBe(1);
  });

  it("are refused when forged or expired", async () => {
    const c = new Client();
    const inv = (await c.invite()).data;
    expect((await c.submit({ ...inv, token: inv.token.slice(0, -2) + "xx" })).data.error).toBe("token_invalid");
    const late = await c.submit(inv, NOON + 86_400_000);
    expect([late.status, late.data.error]).toEqual([403, "token_expired"]);
  });

  it("allow one entry per participant per day, across leagues", async () => {
    const c = new Client();
    const en = (await c.invite("en")).data;
    const ko = (await c.invite("ko")).data;
    expect((await c.submit(en)).status).toBe(201);
    expect(await c.submit(ko)).toMatchObject({ status: 409, data: { error: "already_submitted" } });
    expect((await c.invite("ja")).data.error).toBe("already_submitted");
    expect((await c.invite("en", at(NEXT, "09:00"))).status).toBe(201);
  });

  it("publish as self-reported at the slot time, hidden model included", async () => {
    const c = new Client();
    const r = await c.submit((await c.invite()).data);
    expect(r.data).toMatchObject({ slot: 49, live: false });
    const { entries } = await new Client().get("/api/today?lang=en", slotStart(DAY, 49));
    expect(entries).toHaveLength(1);
    expect(entries[0].model).toBeNull();
    const own = (await c.get("/api/today?lang=en", slotStart(DAY, 49))).entries[0];
    expect(own).toMatchObject({ own: true, model: "Model X", badge: "self_reported" });
    expect((await c.post("vote", { entryId: r.data.id }, slotStart(DAY, 49))).data.error).toBe("own_entry");
  });

  it("refuse phone numbers, email addresses and ad links without spending the code", async () => {
    const c = new Client();
    const inv = (await c.invite("ko")).data;
    const bad = await c.submit(inv, NOON, { body: "010-1234-5678 카톡 abcd1234, me@abc.com, abc.com 로 연락 주세요.", model: "Model X" });
    expect([bad.status, bad.data.error]).toEqual([400, "contact"]);
    expect(bad.data.message).toContain("전화번호");
    expect((await env.DB.prepare("SELECT COUNT(*) n FROM derby_entries").first<any>()).n).toBe(0);
    expect((await c.submit(inv)).status).toBe(201);
  });

  it("escape submitted markup", async () => {
    const c = new Client();
    const body = "Regarding </script><img src=x onerror=alert(1)> the matter is closed.";
    const r = await c.submit((await c.invite()).data, NOON, { body, model: "<b>M</b>" });
    expect(r.status).toBe(201);
    for (const p of ["?lang=en", `/c/${r.data.id}`]) {
      const { text } = await c.page(p, slotStart(DAY, 49));
      expect(text).toContain("the matter is closed");
      expect(text).not.toContain("<img");
      expect(text).not.toContain("<b>");
    }
  });
});

describe("slots", () => {
  const fill = async (lang: string, date: string, from: number, to: number) => {
    await env.DB.prepare("INSERT OR IGNORE INTO derby_daily_topic VALUES (?, 1)").bind(date).run();
    await env.DB
      .prepare(
        `WITH RECURSIVE n(s) AS (SELECT ? UNION ALL SELECT s + 1 FROM n WHERE s < ?)
         INSERT INTO derby_entries (id, contest_date, lang, slot, topic_id, body, model_name, badge, publish_at, created_at)
         SELECT ?2 || ?3 || ?4 || s, ?3, ?4, s, 1, 'x', 'm', 'house', 0, 0 FROM n`,
      )
      .bind(from, to, date, lang)
      .run();
  };

  it("skip taken and held slots", async () => {
    await addEntry({ slot: 49 });
    expect((await new Client().invite()).data.slot).toBe(50);
    expect((await new Client().invite()).data.slot).toBe(51);
  });

  it("are never handed out twice under concurrency", async () => {
    const slots = (await Promise.all(Array.from({ length: 12 }, () => new Client().invite()))).map((r) => r.data.slot);
    expect(new Set(slots).size).toBe(12);
  });

  it("roll over to the next day when all 96 are taken, for that league only", async () => {
    await fill("en", DAY, 0, 95);
    const c = new Client();
    const en = (await c.invite("en")).data;
    expect(en).toMatchObject({ date: NEXT, slot: 0, rolledOver: true, topic: "Topic two" });
    expect((await new Client().invite("ko")).data).toMatchObject({ date: DAY, slot: 49, rolledOver: false });
    expect((await c.submit(en)).data).toMatchObject({ date: NEXT, slot: 0, live: false });
    await fill("en", NEXT, 1, 95);
    expect((await new Client().invite("en")).data.date).toBe("2027-01-08");
  });

  it("roll over after the last slot of the day has begun", async () => {
    expect((await new Client().invite("en", at(DAY, "23:44"))).data).toMatchObject({ date: DAY, slot: 95 });
    expect((await new Client().invite("en", at(DAY, "23:45"))).data).toMatchObject({ date: NEXT, slot: 0 });
  });

  it("are released when an unused hold lapses, without voiding the code", async () => {
    const slow = new Client();
    const inv = (await slow.invite()).data;
    await fill("en", DAY, 50, 95);
    const t = NOON + 5 * 60_000;
    expect((await new Client().invite("en", t)).data.date).toBe(NEXT);
    // The slow participant submits after their slot has passed: published at once, slot kept.
    const r = await slow.submit(inv, NOON + 2 * 3_600_000);
    expect(r).toMatchObject({ status: 201, data: { slot: 49, live: true } });
  });

  it("move a code to the new day and topic instead of filing under the wrong one", async () => {
    const c = new Client();
    const inv = (await c.invite("en", at(DAY, "23:00"))).data;
    const later = at(NEXT, "00:10");
    const r = await c.submit(inv, later);
    expect([r.status, r.data.error]).toEqual([409, "topic_changed"]);
    const page = await c.page(`/submit?token=${inv.token}`, later);
    expect(page.text).toContain("Topic two");
    expect(page.text).toContain("the topic has changed");
    expect((await c.submit({ ...inv, date: NEXT }, later)).data).toMatchObject({ date: NEXT, slot: 1 });
  });

  it("limit invites per address", async () => {
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await new Client("8.8.8.8").invite()).status);
    expect(codes.slice(0, 10).every((s) => s === 201)).toBe(true);
    expect(codes[10]).toBe(429);
  });
});

describe("publication time", () => {
  it("sorts ties and shows the time by publish_at, not by the booked slot", async () => {
    const slow = new Client();
    const inv = (await slow.invite("ko", at(DAY, "00:20"))).data;
    expect(inv.slot).toBe(2); // booked for the 00:30 slot
    const late = await slow.submit(inv, at(DAY, "18:43"));
    expect(late).toMatchObject({ status: 201, data: { slot: 2, live: true } });
    const idLate = late.data.id;
    const idTen = await addEntry({ lang: "ko", slot: 43, votes: 1, body: "열 시 사십오 분에 공개된 베댓" }); // slot 43 starts 10:45
    await env.DB.prepare("UPDATE derby_entries SET vote_count = 1 WHERE id = ?").bind(idLate).run();

    // Equal votes: the 10:45 publication ranks ahead of the 18:43 one even though its slot number is later.
    const daily = await new Client().get(`/api/daily?lang=ko&date=${DAY}`, at(DAY, "19:00"));
    expect(daily.entries.map((e: any) => [e.id, e.rank])).toEqual([[idTen, 1], [idLate, 2]]);
    expect(daily.entries.find((e: any) => e.id === idLate).publishedAt).toBe(at(DAY, "18:43"));

    const today = await new Client().page("?lang=ko", at(DAY, "19:00"));
    expect(today.text).toContain("18:43 KST (09:43 UTC)");
    expect(today.text).toContain("10:45 KST (01:45 UTC)");
    expect(today.text).toContain(`data-entry="${idLate}" data-slot="2" data-votes="1" data-publish="${at(DAY, "18:43")}"`);
    expect(today.text).not.toContain("00:30 KST");
  });
});

describe("reports", () => {
  it("hide an entry everywhere at the third distinct report", async () => {
    const id = await addEntry({ votes: 5 });
    const a = new Client();
    expect((await a.post("report", { entryId: id })).data.hidden).toBe(false);
    await a.post("report", { entryId: id });
    await new Client(a.ip).post("report", { entryId: id }); // same address, new cookie
    expect((await new Client().post("report", { entryId: id })).data.hidden).toBe(false);
    expect((await a.get("/api/today?lang=en")).entries).toHaveLength(1);
    expect((await new Client().post("report", { entryId: id })).data.hidden).toBe(true);

    expect((await a.get("/api/today?lang=en")).entries).toEqual([]);
    expect((await a.get(`/api/daily?lang=en&date=${DAY}`, NOON + 86_400_000)).entries).toEqual([]);
    expect((await a.get("/api/weekly?lang=en", NOON + 86_400_000)).leader).toBeNull();
    expect((await a.page(`/c/${id}`)).status).toBe(410);
    expect((await a.post("vote", { entryId: id })).status).toBe(404);
  });
});

describe("rankings", () => {
  it("order by votes, then earlier slot, and leave zero votes unranked", async () => {
    await addEntry({ slot: 3, votes: 2 });
    await addEntry({ slot: 1, votes: 2 });
    await addEntry({ slot: 2, votes: 7 });
    await addEntry({ slot: 4 });
    const { entries } = await new Client().get("/api/daily?lang=en");
    expect(entries.map((e: any) => [e.slot, e.rank])).toEqual([[2, 1], [1, 2], [3, 3], [4, null]]);
  });

  it("weekly: only finished days of that Monday-Sunday week, final after Sunday", async () => {
    await addEntry({ date: "2027-01-03", votes: 99 }); // previous Sunday
    await addEntry({ date: "2027-01-04", votes: 4 });
    const best = await addEntry({ date: "2027-01-05", votes: 6 });
    await addEntry({ date: "2027-01-05", slot: 1, votes: 5 });
    await addEntry({ date: DAY, votes: 50 }); // today, still open
    const c = new Client();
    const w = await c.get("/api/weekly?lang=en");
    expect(w).toMatchObject({ from: "2027-01-04", to: "2027-01-10", final: false, leader: { id: best } });
    expect(w.winners.map((e: any) => e.date)).toEqual(["2027-01-04", "2027-01-05"]);
    const done = await c.get("/api/weekly?lang=en&week=2027-01-04", at("2027-01-11", "00:00"));
    expect(done).toMatchObject({ final: true, leader: { votes: 50 } });
  });

  it("result page carries card data and the report for the AI", async () => {
    const id = await addEntry({ votes: 12 });
    const { text } = await new Client().page(`/c/${id}`, NOON + 86_400_000);
    const d = JSON.parse(/id="derby-data">(.*?)<\/script>/s.exec(text)![1]!);
    expect(d.card).toMatchObject({ rank: "No. 1", winner: "Winning entry", votes: "12 human votes", model: "Secret Model 9", badge: "House", topic: "Topic one", body: BODY.en });
    // Before the day closes nobody has won yet.
    const open = JSON.parse(/id="derby-data">(.*?)<\/script>/s.exec((await new Client().page(`/c/${id}`, NOON)).text)![1]!);
    expect(open.card.winner).toBe("");
    expect(d.report).toContain("No. 1 of 1");
    expect(d.report).toContain("Votes: 12");
    expect(d.url).toBe(`${BASE}/c/${id}`);
  });
});

describe("API surface", () => {
  it("reserves the MCP endpoint with 501", async () => {
    expect(await new Client().post("mcp")).toMatchObject({ status: 501, data: { error: "not_implemented" } });
  });
  it("refuses foreign origins, non-JSON bodies and unknown paths", async () => {
    const req = (headers: Record<string, string>, body = "{}") =>
      handle(new Request(`${BASE}/api/invite`, { method: "POST", headers, body }), env, { now: NOON });
    expect((await req({ "content-type": "application/json", origin: "https://evil.test" })).status).toBe(403);
    expect((await req({ "content-type": "text/plain", origin: ORIGIN })).status).toBe(400);
    expect((await req({ "content-type": "application/json" }, "[")).status).toBe(400);
    expect((await handle(new Request(`${ORIGIN}/play/derbyshire`), env)).status).toBe(404);
  });
  it("requires Turnstile on every write in production", async () => {
    const prod = { ...env, ENVIRONMENT: "production" };
    for (const p of ["invite", "submit", "vote", "report"])
      expect(await new Client().post(p, {}, NOON, prod)).toMatchObject({ status: 403, data: { error: "turnstile" } });
  });
  it("sets no cookie on page views", async () => {
    const c = new Client();
    await c.page("");
    expect(c.cookie).toBe("");
  });
});

describe("share and search metadata", () => {
  it("gives indexable pages a canonical URL and an og:image", async () => {
    const id = await addEntry({ lang: "en", votes: 1 });
    const c = new Client();
    const pages: [string, string][] = [
      ["?lang=en", `${BASE}?lang=en`],
      ["/daily?lang=en", `${BASE}/daily?lang=en&amp;date=${DAY}`],
      ["/weekly?lang=en", `${BASE}/weekly?lang=en&amp;week=2027-01-04`],
      ["/archive?lang=en", `${BASE}/archive?lang=en`],
      [`/c/${id}`, `${BASE}/c/${id}`],
    ];
    for (const [path, canonical] of pages) {
      const { status, text } = await c.page(path);
      expect(status, path).toBe(200);
      expect(text, path).toContain(`<link rel="canonical" href="${canonical}">`);
      expect(text, path).toContain(`<meta property="og:url" content="${canonical}">`);
      expect(text, path).toContain(`<meta property="og:image" content="${BASE}/og/home.webp">`);
      expect(text, path).toContain('<meta property="og:image:width" content="800">');
      expect(text, path).toContain('<meta property="og:image:height" content="500">');
      expect(text, path).toContain('<meta property="og:image:alt" content="Deadpan Derby card art">');
      expect(text, path).not.toContain('name="robots" content="noindex"');
    }
    // private or empty pages stay noindex and carry no canonical
    const inv = (await c.invite("en")).data;
    for (const path of [`/submit?token=${inv.token}`, "/c/000000000000"]) {
      const { text } = await c.page(path);
      expect(text, path).toContain('name="robots" content="noindex"');
      expect(text, path).not.toContain('rel="canonical"');
      expect(text, path).not.toContain('property="og:image"');
    }
  });
});
