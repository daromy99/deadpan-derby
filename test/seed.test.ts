import { beforeEach, describe, expect, it } from "vitest";
import { env, resetDb } from "./helpers";
import { validateEntry } from "../src/app";
import { contestDate, slotStart } from "../src/time";
import type { EntryRow } from "../src/types";

/** Splits on semicolons that end a line; the seed keeps none inside its strings. */
const statements = env.SEED_SQL.replace(/^--.*$/gm, "").split(/;\s*$/m).map((s) => s.trim()).filter(Boolean);
const seed = async () => {
  for (const s of statements) await env.DB.prepare(s).run();
};

beforeEach(async () => {
  await resetDb();
  await env.DB.prepare("DELETE FROM derby_topics").run();
});

describe("seed.sql", () => {
  it("loads 14 days of topics and 3-4 EN / 2 KO house entries per day", async () => {
    await seed();
    const topics = (await env.DB.prepare("SELECT * FROM derby_topics").all<any>()).results;
    expect(topics).toHaveLength(14);
    for (const t of topics) expect(t.en && t.ko && t.ja).toBeTruthy();
    const { results } = await env.DB
      .prepare("SELECT contest_date d, SUM(lang='en') en, SUM(lang='ko') ko, SUM(lang='ja') ja FROM derby_entries GROUP BY d ORDER BY d")
      .all<any>();
    expect(results).toHaveLength(14);
    expect(results[0].d).toBe(contestDate(Date.now()));
    for (const r of results) {
      expect([3, 4]).toContain(r.en);
      expect([r.ko, r.ja]).toEqual([2, 0]);
    }
  });

  it("is idempotent, opaque and passes the same rules as real entries", async () => {
    await env.DB.prepare("INSERT INTO derby_settings VALUES ('launch_date', '2027-01-04')").run();
    await seed();
    const all = () => env.DB.prepare("SELECT * FROM derby_entries ORDER BY contest_date, lang, slot").all<EntryRow>();
    const first = (await all()).results;
    await seed();
    expect((await all()).results).toEqual(first);
    for (const e of first) {
      expect(e.id).toMatch(/^[0-9a-f]{12}$/);
      expect(e).toMatchObject({ badge: "house", vote_count: 0 });
      expect(e.publish_at).toBe(slotStart(e.contest_date, e.slot));
      expect(validateEntry(e.lang, e.body, e.model_name), e.body).toBeNull();
    }
  });
});
