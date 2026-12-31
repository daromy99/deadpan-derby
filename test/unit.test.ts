import { describe, expect, it, vi } from "vitest";
import { addDays, contestDate, isDate, slotLabel, slotOf, slotStart, weekStart } from "../src/time";
import { hashIp, ipBucket, openToken, signToken } from "../src/crypto";
import { matchesLeague, validateEntry } from "../src/app";
import { STR } from "../src/i18n";
import { today as todayView } from "../src/views";
import { LANGS } from "../src/types";
import { turnstileBypassed, verifyTurnstile } from "../src/turnstile";
import { env } from "./helpers";

const ms = Date.parse;

describe("KST/UTC day boundary", () => {
  it("turns the contest day at 15:00 UTC", () => {
    expect(contestDate(ms("2026-12-31T14:59:59.999Z"))).toBe("2026-12-31");
    expect(contestDate(ms("2026-12-31T15:00:00Z"))).toBe("2027-01-01");
  });
  it("maps instants to slots 0..95", () => {
    expect(slotOf(ms("2026-12-31T14:59:59.999Z"))).toBe(95);
    expect(slotOf(ms("2026-12-31T15:00:00Z"))).toBe(0);
    expect(slotOf(ms("2026-12-31T15:15:00Z"))).toBe(1);
    expect(slotOf(ms("2027-01-01T00:00:00Z"))).toBe(36);
  });
  it("round-trips slot starts", () => {
    expect(new Date(slotStart("2027-01-01", 0)).toISOString()).toBe("2026-12-31T15:00:00.000Z");
    for (const s of [0, 1, 36, 95]) {
      expect(slotOf(slotStart("2027-01-01", s))).toBe(s);
      expect(contestDate(slotStart("2027-01-01", s))).toBe("2027-01-01");
    }
    expect(slotLabel("2027-01-01", 1)).toBe("00:15 KST (15:15 UTC)");
  });
  it("starts weeks on Monday", () => {
    expect(weekStart("2027-01-04")).toBe("2027-01-04");
    expect(weekStart("2027-01-10")).toBe("2027-01-04");
    expect(weekStart("2027-01-11")).toBe("2027-01-11");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("rejects malformed dates", () => {
    expect(isDate("2027-02-30")).toBe(false);
    expect(isDate("2027-1-1")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
  });
});

describe("tokens", () => {
  const p = { i: "abc", l: "ko" as const, d: "2027-01-01", e: 123 };
  it("opens what it signed and nothing else", async () => {
    const tok = await signToken(p, "s1");
    expect(await openToken(tok, "s1")).toEqual(p);
    expect(await openToken(tok, "s2")).toBeNull();
    const [body, sig] = tok.split(".");
    const forged = (await signToken({ ...p, l: "en" }, "x")).split(".")[0];
    expect(await openToken(`${forged}.${sig}`, "s1")).toBeNull();
    expect(await openToken(`${body}.`, "s1")).toBeNull();
    expect(await openToken("", "s1")).toBeNull();
  });
});

describe("IP hashing", () => {
  it("rotates daily and never contains the address", async () => {
    const a = await hashIp("203.0.113.9", "2027-01-01", "s");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(await hashIp("203.0.113.9", "2027-01-01", "s"));
    expect(a).not.toBe(await hashIp("203.0.113.9", "2027-01-02", "s"));
    expect(a).not.toBe(await hashIp("203.0.113.9", "2027-01-01", "other"));
  });
  it("groups IPv6 addresses by /64", () => {
    expect(ipBucket("2001:db8:1:2::1")).toBe(ipBucket("2001:0db8:0001:0002:aaaa:bbbb:cccc:dddd"));
    expect(ipBucket("2001:db8:1:2::1")).not.toBe(ipBucket("2001:db8:1:3::1"));
    expect(ipBucket("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipBucket("1.2.3.4")).toBe("1.2.3.4");
  });
});

describe("entry validation", () => {
  it("keeps each league in its own language", () => {
    expect(matchesLeague("en", "A plain sentence.")).toBe(true);
    expect(matchesLeague("en", "평범한 문장입니다.")).toBe(false);
    expect(matchesLeague("ko", "평범한 문장입니다.")).toBe(true);
    expect(matchesLeague("ko", "A plain sentence.")).toBe(false);
    expect(matchesLeague("ja", "普通の文です。")).toBe(true);
    expect(matchesLeague("ja", "평범한 문장입니다.")).toBe(false);
  });
  it("rejects bad content", () => {
    expect(validateEntry("en", "", "M")).toBe("bad_body");
    expect(validateEntry("en", "a".repeat(501), "M")).toBe("bad_body");
    expect(validateEntry("en", "a".repeat(500), "M")).toBeNull();
    expect(validateEntry("en", "fine", "")).toBe("bad_model");
    expect(validateEntry("en", "see https://x.test", "M")).toBe("links");
    expect(validateEntry("en", "I, model x, regret this.", "Model X")).toBe("model_in_body");
  });
});

describe("Turnstile", () => {
  it("honours the bypass only outside production", () => {
    expect(turnstileBypassed(env)).toBe(true);
    expect(turnstileBypassed({ ...env, ENVIRONMENT: "production" })).toBe(false);
    expect(turnstileBypassed({ ...env, TURNSTILE_BYPASS: "false" })).toBe(false);
  });
  it("fails closed without configuration, token or network", async () => {
    const prod = { ...env, ENVIRONMENT: "production", TURNSTILE_SECRET: "k" };
    const ok = vi.fn(async () => Response.json({ success: true })) as unknown as typeof fetch;
    const no = vi.fn(async () => Response.json({ success: false })) as unknown as typeof fetch;
    const down = vi.fn(async () => { throw new Error("down"); }) as unknown as typeof fetch;
    expect(await verifyTurnstile({ ...prod, TURNSTILE_SECRET: undefined }, "t", "ip", ok)).toBe(false);
    expect(await verifyTurnstile(prod, undefined, "ip", ok)).toBe(false);
    expect(await verifyTurnstile(prod, "t", "ip", ok)).toBe(true);
    expect(await verifyTurnstile(prod, "t", "ip", no)).toBe(false);
    expect(await verifyTurnstile(prod, "t", "ip", down)).toBe(false);
  });
});

describe("translations", () => {
  it("only use placeholders the English string provides", () => {
    const vars = (s: string) => [...new Set([...s.matchAll(/\{\w+\}/g)].map((m) => m[0]))].sort();
    for (const key of Object.keys(STR.en) as (keyof typeof STR.en)[])
      for (const l of LANGS) {
        const unknown = vars(STR[l][key]).filter((v) => !vars(STR.en[key]).includes(v));
        expect(unknown, `${l}.${key}`).toEqual([]);
      }
  });
});

describe("entry list sort", () => {
  const view = (id: string, slot: number, votes: number) => ({
    id, date: "2027-01-05", lang: "ko" as const, slot, body: `entry ${id}`, votes, rank: null,
    revealed: false, model: null, badge: null, voted: false, own: false, open: true,
    reactions: { brutal: 0, overruled: 0, too_far: 0 }, my_reactions: [],
  });
  const page = { siteKey: "", origin: "https://derby.test" };
  const topic = { id: 1, en: "Topic", ko: "주제", ja: "お題" };
  it("renders votes first with ties by earlier slot, and a newest-first toggle", () => {
    const html = todayView("ko", page, {
      topic, date: "2027-01-05",
      entries: [view("a", 5, 0), view("b", 3, 2), view("c", 8, 2), view("d", 1, 1)],
    });
    const rows = [...html.matchAll(/<li class="entry" data-entry="(\w+)" data-slot="(\d+)" data-votes="(\d+)"/g)]
      .map((m) => [m[1], Number(m[2]), Number(m[3])]);
    expect(rows).toEqual([["b", 3, 2], ["c", 8, 2], ["d", 1, 1], ["a", 5, 0]]);
    expect(html).toContain('<button type="button" data-sort="top" aria-pressed="true">추천순</button>');
    expect(html).toContain('<button type="button" data-sort="new" aria-pressed="false">최신순</button>');
    expect(html.indexOf('class="sort"')).toBeLessThan(html.indexOf('<ol class="entries">'));
  });
  it("labels the toggle in each league and hides it when the list is empty", () => {
    const labels = { en: ["Top", "New"], ko: ["추천순", "최신순"], ja: ["人気順", "新着順"] } as const;
    for (const l of LANGS) {
      const html = todayView(l, page, { topic, date: "2027-01-05", entries: [view("a", 0, 0)] });
      expect(html).toContain(`>${labels[l][0]}</button>`);
      expect(html).toContain(`>${labels[l][1]}</button>`);
      expect(todayView(l, page, { topic, date: "2027-01-05", entries: [] })).not.toContain('data-sort="top"');
    }
  });
});
