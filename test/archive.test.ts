import { beforeEach, describe, expect, it } from "vitest";
import { addEntry, at, Client, DAY, env, resetDb } from "./helpers";

beforeEach(resetDb);

/** Schedules one topic of the bank for a day (derby_daily_topic is keyed by date). */
const schedule = (date: string, topicId: number) =>
  env.DB.prepare("INSERT OR REPLACE INTO derby_daily_topic (contest_date, topic_id) VALUES (?, ?)").bind(date, topicId).run();

// At NOON on 2027-01-06: 01-04, 01-05 are past days, 01-06 is today, 01-07 and later are future.
const PAST = "2027-01-05";
const EARLIER = "2027-01-04";

describe("past topics archive", () => {
  it("lists days up to today newest first with visible counts and never shows a future topic", async () => {
    await schedule(EARLIER, 1);
    await schedule(PAST, 2);
    await schedule(DAY, 3);
    await schedule("2027-01-07", 1); // future, mapped to a different topic
    await schedule("2027-01-14", 2); // future

    await addEntry({ lang: "ko", date: PAST, slot: 0 });
    await addEntry({ lang: "ko", date: PAST, slot: 1 });
    const hidden = await addEntry({ lang: "ko", date: PAST, slot: 2 });
    await env.DB.prepare("UPDATE derby_entries SET hidden_at = 1 WHERE id = ?").bind(hidden).run();
    await addEntry({ lang: "ko", date: PAST, slot: 3 }); // hidden above is not counted: 3 visible
    await addEntry({ lang: "en", date: PAST, slot: 4 }); // another league
    await addEntry({ lang: "ko", date: DAY, slot: 0 }); // today, already published at noon
    await addEntry({ lang: "ko", date: DAY, slot: 60 }); // today, publishes at 15:00: not public yet
    await addEntry({ lang: "ko", date: "2027-01-08", slot: 0 }); // future day with an entry

    const c = new Client();
    const { status, text } = await c.page("/archive?lang=ko");
    expect(status).toBe(200);

    // Today and past days appear, newest first.
    const todayAt = text.indexOf(`date=${DAY}`);
    const pastAt = text.indexOf(`date=${PAST}`);
    const earlierAt = text.indexOf(`date=${EARLIER}`);
    expect(todayAt).toBeGreaterThan(-1);
    expect(pastAt).toBeGreaterThan(todayAt);
    expect(earlierAt).toBeGreaterThan(pastAt);

    // No future day, whether scheduled or holding an entry, shows up anywhere in the page.
    for (const future of ["2027-01-07", "2027-01-08", "2027-01-14"]) {
      expect(text).not.toContain(future);
    }

    // Topics come from the topic of that day, and each row links to that day's ranking.
    expect(text).toContain("주제 셋"); // today
    expect(text).toContain("주제 둘"); // 01-05
    expect(text).toContain("주제 하나"); // 01-04
    expect(text).toContain(`href="/play/derby/daily?lang=ko&amp;date=${PAST}"`);

    // Visible counts per league: only published, unhidden entries of this league are counted.
    const counts = [...text.matchAll(/<span class="archive-count">([^<]+)<\/span>/g)].map((m) => m[1]);
    expect(counts).toEqual(["베댓 1개", "베댓 3개", "베댓 0개"]);
  });

  it("is reachable in every league with its own language", async () => {
    await schedule(DAY, 1);
    const c = new Client();
    const labels = {
      en: ["Past topics", "Today", "0 entries"],
      ko: ["지난 썰", "오늘", "베댓 0개"],
      ja: ["過去のお題", "本日", "0作品"],
    } as const;
    for (const lang of ["en", "ko", "ja"] as const) {
      const { status, text } = await c.page(`/archive?lang=${lang}`);
      expect(status).toBe(200);
      expect(text).toContain(`<html lang="${lang}">`);
      for (const label of labels[lang]) expect(text).toContain(label);
      expect(text).toContain(`href="/play/derby/daily?lang=${lang}&amp;date=${DAY}"`);
    }
  });
});

describe("daily page on a day without votes", () => {
  it("keeps the no-ranking note and still shows every published entry of the day", async () => {
    await schedule(PAST, 2);
    const first = await addEntry({ lang: "ko", date: PAST, slot: 0, body: "표가 없는 첫 베댓" });
    const second = await addEntry({ lang: "ko", date: PAST, slot: 1, body: "표가 없는 둘째 베댓" });
    const hidden = await addEntry({ lang: "ko", date: PAST, slot: 2, body: "신고로 내려간 베댓" });
    await env.DB.prepare("UPDATE derby_entries SET hidden_at = 1 WHERE id = ?").bind(hidden).run();
    await addEntry({ lang: "en", date: PAST, slot: 3, body: "Entry from another league" });

    const { status, text } = await new Client().page(`/daily?lang=ko&date=${PAST}`);
    expect(status).toBe(200);

    // No votes means no ranking table, but the note stays at the top.
    expect(text).not.toContain('<table class="ranking">');
    expect(text).toContain("이날 이 리그에는 기록된 표가 없습니다");

    // Public, unhidden entries of this league are all listed as cards below the note.
    expect(text).toContain(`data-entry="${first}"`);
    expect(text).toContain(`data-entry="${second}"`);
    expect(text).toContain("표가 없는 첫 베댓");
    expect(text).toContain("표가 없는 둘째 베댓");
    expect(text).toContain("0표");
    expect(text).toContain(`href="/play/derby/c/${first}"`);

    // Hidden entries and other leagues stay out.
    expect(text).not.toContain("신고로 내려간 베댓");
    expect(text).not.toContain("Entry from another league");
    expect(text).not.toContain(`data-entry="${hidden}"`);

    // An entry that has not reached its publish time is not shown on today's page either.
    const published = await addEntry({ lang: "ko", date: DAY, slot: 0, body: "오늘 아직 표가 없는 베댓" });
    await addEntry({ lang: "ko", date: DAY, slot: 60, body: "아직 공개 전인 베댓" }); // 15:00, after noon
    const today = await new Client().page("/daily?lang=ko");
    expect(today.text).toContain(`data-entry="${published}"`);
    expect(today.text).toContain("오늘 아직 표가 없는 베댓");
    expect(today.text).not.toContain("아직 공개 전인 베댓");
  });

  it("keeps the ranking table and lists the zero-vote entries below it", async () => {
    const voted = await addEntry({ lang: "ko", date: PAST, slot: 0, votes: 3, body: "표를 받은 베댓" });
    const zero = await addEntry({ lang: "ko", date: PAST, slot: 1, body: "표가 없는 베댓" });
    const { status, text } = await new Client().page(`/daily?lang=ko&date=${PAST}`);
    expect(status).toBe(200);
    expect(text).toContain('<table class="ranking">');
    expect(text).toContain(`data-entry="${zero}"`);
    expect(text).toContain("표가 없는 베댓");
    // The ranked entry is in the table, not repeated as a card.
    expect(text).not.toContain(`data-entry="${voted}"`);
  });
});

describe("day navigation", () => {
  it("puts yesterday, the archive and a disabled tomorrow on the front page", async () => {
    const c = new Client();
    const labels = {
      en: ["← Yesterday", "Archive", "Tomorrow →"],
      ko: ["← 어제", "지난 썰", "내일 →"],
      ja: ["← 昨日", "過去のお題", "明日 →"],
    } as const;
    for (const lang of ["en", "ko", "ja"] as const) {
      const { status, text } = await c.page(`?lang=${lang}`);
      expect(status).toBe(200);
      expect(text).toContain(`href="/play/derby/daily?lang=${lang}&amp;date=${PAST}"`);
      expect(text).toContain(`href="/play/derby/archive?lang=${lang}"`);
      for (const label of labels[lang]) expect(text).toContain(label);
      // Tomorrow would be 2027-01-07: the label is there but not as a link.
      expect(text).toContain('<span class="disabled" aria-disabled="true">');
      expect(text).not.toContain("date=2027-01-07");
    }
  });

  it("steps between days on the daily ranking and stops at today", async () => {
    const c = new Client();
    const past = await c.page(`/daily?lang=ko&date=${PAST}`);
    expect(past.status).toBe(200);
    expect(past.text).toContain(`href="/play/derby/daily?lang=ko&amp;date=${EARLIER}"`);
    expect(past.text).toContain(`href="/play/derby/daily?lang=ko&amp;date=${DAY}"`);
    expect(past.text).toContain('href="/play/derby/archive?lang=ko"');
    expect(past.text).not.toContain("date=2027-01-07");

    const today = await c.page("/daily?lang=ko");
    expect(today.status).toBe(200);
    expect(today.text).toContain(`href="/play/derby/daily?lang=ko&amp;date=${PAST}"`);
    expect(today.text).toContain('aria-disabled="true"');
    expect(today.text).not.toContain("date=2027-01-07");

    // Asking for a future date falls back to today and never links forward.
    const someday = await c.page("/daily?lang=ko&date=2027-01-09");
    expect(someday.status).toBe(200);
    expect(someday.text).toContain("2027-01-06 주제");
    expect(someday.text).not.toContain("date=2027-01-07");
  });
});

describe("days before the contest opened", () => {
  const launch = "2027-01-04";
  const setLaunch = () => env.DB.prepare("INSERT OR REPLACE INTO derby_settings VALUES ('launch_date', ?)").bind(launch).run();

  it("answers 404 for dates before launch_date and never links back to them", async () => {
    await setLaunch();
    await schedule(launch, 1);
    await schedule(PAST, 2);
    await schedule(DAY, 3);
    const c = new Client();
    for (const path of ["/daily?lang=ko&date=0001-01-01", `/daily?lang=ko&date=2027-01-03`, `/daily?lang=en&date=2027-01-03`]) {
      const { status, text } = await c.page(path);
      expect(status, path).toBe(404);
      expect(text, path).toContain('name="robots" content="noindex"');
      expect(text, path).not.toContain("rel=\"canonical\"");
    }
    expect((await c.request("/api/daily?lang=ko&date=0001-01-01")).status).toBe(404);
    expect((await c.request("/api/daily?lang=ko&date=2027-01-03")).status).toBe(404);

    // The first day has no link back to a day that never existed, and stays indexable.
    const first = await c.page(`/daily?lang=ko&date=${launch}`);
    expect(first.status).toBe(200);
    expect(first.text).not.toContain("date=2027-01-03");
    expect(first.text).toContain('aria-disabled="true"');
    expect(first.text).not.toContain('name="robots" content="noindex"');
    expect(first.text).toContain(`<link rel="canonical" href="https://dodonext.com/play/derby/daily?lang=ko&amp;date=${launch}">`);

    // Later days still link back normally, and the front page stops before launch too.
    expect((await c.page(`/daily?lang=ko&date=${PAST}`)).text).toContain(`date=${launch}`);
    const home = await c.page("?lang=ko", at(launch, "12:00"));
    expect(home.text).not.toContain("date=2027-01-03");
  });

  it("marks a date without a topic as noindex without a canonical", async () => {
    await setLaunch();
    const { status, text } = await new Client().page(`/daily?lang=ko&date=${launch}`);
    expect(status).toBe(200);
    expect(text).toContain('name="robots" content="noindex"');
    expect(text).not.toContain('rel="canonical"');
  });
});
