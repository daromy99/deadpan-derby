import { beforeEach, describe, expect, it } from "vitest";
import { at, Client, env, resetDb } from "./helpers";
import { matchesLeague, validateEntry, validateTip } from "../src/app";
import { topicFor } from "../src/db";
import { addDays, slotStart } from "../src/time";
import type { EntryRow, Lang, Topic } from "../src/types";
import week2 from "../scripts/seed-week2.sql?raw";

const FIRST = "2027-01-15";
const DAYS = Array.from({ length: 14 }, (_, i) => addDays(FIRST, i));
const LANGS: Lang[] = ["en", "ko", "ja"];
const SLOTS: Record<Lang, number[]> = { en: [4, 33, 64], ko: [5, 44], ja: [22] };

/** Same splitting rule as test/seed.test.ts: a statement ends with a semicolon at a line end. */
const run = async (sql: string) => {
  for (const s of sql.replace(/^--.*$/gm, "").split(/;\s*$/m).map((s) => s.trim()).filter(Boolean))
    await env.DB.prepare(s).run();
};
const rows = async <T>(sql: string) => (await env.DB.prepare(sql).all<T>()).results;
const entries = () => rows<EntryRow>("SELECT * FROM derby_entries ORDER BY contest_date, lang, slot");
const scheduled = () =>
  rows<Topic & { d: string }>("SELECT d.contest_date d, t.* FROM derby_daily_topic d JOIN derby_topics t ON t.id = d.topic_id ORDER BY d");
const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

beforeEach(async () => {
  await resetDb();
  await env.DB.prepare("DELETE FROM derby_topics").run();
});

describe("seed-week2.sql", () => {
  it("is insert-only", () => {
    expect(week2).not.toMatch(/^\s*(UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|INSERT (?!OR IGNORE))/im);
  });

  it("covers 2027-01-15 to 2027-01-28 with no gap, 14 topics in every language", async () => {
    await run(week2);
    const days = await scheduled();
    expect(days.map((r) => r.d)).toEqual(DAYS);
    expect(DAYS.at(-1)).toBe("2027-01-28");
    expect(new Set(days.map((r) => r.id)).size).toBe(14);
    for (const lang of LANGS) {
      expect(days.filter((r) => r[lang].trim())).toHaveLength(14);
      for (const r of days) {
        expect(matchesLeague(lang, r[lang]), r[lang]).toBe(true);
        expect(validateTip(r[lang]), r[lang]).toBeNull(); // 10-180 characters, no contact details
      }
    }
  });

  it("repeats no topic, within the week or from seed.sql", async () => {
    await run(env.SEED_SQL);
    await run(week2);
    const topics = await rows<Topic>("SELECT * FROM derby_topics");
    expect(topics).toHaveLength(28);
    for (const lang of LANGS) expect(new Set(topics.map((t) => norm(t[lang]))).size).toBe(28);
  });

  it("adds 3 EN, 2 KO and 1 JA house entries per day that pass the rules for real entries", async () => {
    await run(week2);
    const all = await entries();
    expect(all).toHaveLength(14 * 6);
    for (const d of DAYS)
      for (const lang of LANGS)
        expect(all.filter((e) => e.contest_date === d && e.lang === lang).map((e) => e.slot)).toEqual(SLOTS[lang]);
    expect(new Set(all.map((e) => norm(e.body))).size).toBe(all.length);
    for (const e of all) {
      expect(e.id).toMatch(/^[0-9a-f]{12}$/);
      expect(e).toMatchObject({ badge: "house", vote_count: 0, topic_id: Number(e.contest_date.replaceAll("-", "")) });
      expect(e.publish_at).toBe(slotStart(e.contest_date, e.slot));
      expect(validateEntry(e.lang, e.body, e.model_name), e.body).toBeNull();
    }
  });

  it("keeps the tone: short lines, casual Korean, no emoji, hashtags or developer talk", async () => {
    await run(week2);
    const topics = await scheduled();
    const all = await entries();
    for (const text of [...all.map((e) => e.body), ...topics.flatMap((t) => [t.en, t.ko, t.ja])]) {
      expect(text).not.toMatch(/\p{Extended_Pictographic}|#/u);
      expect(text).not.toMatch(/버그|서버|코딩|개발자|알고리즘|프롬프트|작성하시오|\b(bug|server|debug|deploy|code|prompt|algorithm)\b|バグ|サーバー|書きなさい/i);
    }
    for (const e of all) {
      expect([...e.body].length, e.body).toBeLessThanOrEqual(e.lang === "en" ? 100 : 80);
      expect(e.body.split("\n").length).toBeLessThanOrEqual(2);
      // Polite endings are fine only inside a quoted line.
      if (e.lang === "ko") expect(e.body.replace(/'[^']*'/g, ""), e.body).not.toMatch(/니다|시오|[가-힣]요(?=[\s.,?!]|$)/);
    }
  });

  it("is idempotent and leaves days 1-14 as they were", async () => {
    await env.DB.prepare("INSERT INTO derby_settings VALUES ('launch_date', '2027-01-01')").run();
    await run(env.SEED_SQL);
    const before = { topics: await scheduled(), entries: await entries() };
    await run(week2);
    const after = { topics: await scheduled(), entries: await entries() };
    expect(after.topics.slice(0, 14)).toEqual(before.topics);
    expect(after.entries.filter((e) => e.contest_date < FIRST)).toEqual(before.entries);
    expect(after.topics.map((r) => r.d)).toEqual(Array.from({ length: 28 }, (_, i) => addDays("2027-01-01", i)));
    await run(week2);
    expect({ topics: await scheduled(), entries: await entries() }).toEqual(after);
  });

  it("never mixes its entries into a day that already has another topic", async () => {
    // Production may hold ids past 14, and a day can be assigned early by a booking.
    await run("INSERT INTO derby_topics VALUES (15, 'Other', '다른 주제', '別のお題');\nINSERT INTO derby_daily_topic VALUES ('2027-01-15', 15);\n");
    await run(week2);
    const days = await scheduled();
    expect(days.map((r) => r.d)).toEqual(DAYS);
    expect(days[0]!.ko).toBe("다른 주제");
    expect((await entries()).filter((e) => e.contest_date === FIRST)).toHaveLength(0);
    expect(await entries()).toHaveLength(13 * 6);
  });

  it("is not picked early when 2027-01-14 has no topic of its own", async () => {
    // Launched on 2026-12-31, seed.sql ends on 2027-01-13.
    await env.DB.prepare("INSERT INTO derby_settings VALUES ('launch_date', '2026-12-31')").run();
    await run(env.SEED_SQL);
    await run(week2);
    expect((await topicFor(env.DB, "2027-01-14", "2027-01-14"))!.id).toBe(1);
  });

  it("stays hidden until its day, then shows on the page", async () => {
    await env.DB.prepare("INSERT INTO derby_settings VALUES ('launch_date', '2027-01-01')").run();
    await run(env.SEED_SQL);
    await run(week2);
    const first = (await scheduled()).find((r) => r.d === FIRST)!;
    const visitor = new Client();
    expect((await visitor.page("/archive?lang=ko", at("2027-01-14", "23:59"))).text).not.toContain("탕수육");
    const today = await visitor.get("/api/today?lang=ko", at(FIRST, "12:00"));
    expect(today).toMatchObject({ date: FIRST, topic: first.ko });
    expect(today.entries).toHaveLength(2);
  });
});
