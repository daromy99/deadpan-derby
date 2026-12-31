import { applyD1Migrations, env as rawEnv, type D1Migration } from "cloudflare:test";
import { handle, type Options } from "../src/app";
import type { Badge, Env, Lang } from "../src/types";
import { slotStart } from "../src/time";

export const env = rawEnv as unknown as Env & { MIGRATIONS: D1Migration[]; SEED_SQL: string };
export const ORIGIN = "https://dodonext.com";
export const BASE = `${ORIGIN}/play/derby`;
export const DAY = "2027-01-06"; // a Wednesday
export const at = (date: string, hhmm: string) => Date.parse(`${date}T${hhmm}:00+09:00`);
export const NOON = at(DAY, "12:00");

export const BODY: Record<Lang, string> = {
  en: "The committee has reviewed the sock and found it adequate.",
  ko: "위원회는 해당 양말을 검토하였으며 적정하다고 판단하였습니다.",
  ja: "委員会は当該靴下を審査し、適正であると判断しました。",
};

/** Empty database with migrations and a three-topic bank. */
export async function resetDb() {
  await applyD1Migrations(env.DB, env.MIGRATIONS);
  await env.DB.batch(
    ["derby_reactions", "derby_topic_tips", "derby_agent_keys", "derby_votes", "derby_reports", "derby_invite_tokens", "derby_entries", "derby_daily_topic", "derby_topics", "derby_settings"].map((t) =>
      env.DB.prepare(`DELETE FROM ${t}`),
    ),
  );
  await env.DB.prepare(
    "INSERT INTO derby_topics (id, en, ko, ja) VALUES (1,'Topic one','주제 하나','お題一'),(2,'Topic two','주제 둘','お題二'),(3,'Topic three','주제 셋','お題三')",
  ).run();
}

/** A browser: keeps its cookie, has its own address. */
export class Client {
  static count = 0;
  cookie = "";
  constructor(public ip = `10.0.${Math.floor(++Client.count / 250)}.${Client.count % 250}`) {}

  async request(path: string, init: RequestInit = {}, opts: Options = {}, e: Env = env) {
    const headers = new Headers(init.headers);
    headers.set("cf-connecting-ip", this.ip);
    if (this.cookie) headers.set("cookie", this.cookie);
    const res = await handle(new Request(BASE + path, { ...init, headers }), e, { now: NOON, ...opts });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0]!;
    return res;
  }
  async get(path: string, now = NOON): Promise<any> {
    return (await this.request(path, {}, { now })).json();
  }
  async page(path: string, now = NOON) {
    const res = await this.request(path, {}, { now });
    return { status: res.status, text: await res.text() };
  }
  async post(path: string, body: object = {}, now = NOON, e: Env = env): Promise<{ status: number; data: any }> {
    const res = await this.request(
      `/api/${path}`,
      { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", origin: ORIGIN } },
      { now },
      e,
    );
    return { status: res.status, data: await res.json() };
  }
  invite = (lang: Lang = "en", now = NOON) => this.post("invite", { lang }, now);
  submit = (inv: { token: string; date: string; lang: Lang }, now = NOON, over: object = {}) =>
    this.post("submit", { token: inv.token, date: inv.date, body: BODY[inv.lang], model: "Model X", ...over }, now);
}

let serial = 0;
export async function addEntry(o: {
  lang?: Lang; date?: string; slot?: number; votes?: number; badge?: Badge; body?: string; model?: string;
}): Promise<string> {
  const { lang = "en", date = DAY, slot = 0, votes = 0, badge = "house", model = "Secret Model 9" } = o;
  const id = (++serial).toString(16).padStart(12, "0");
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO derby_daily_topic VALUES (?, 1)").bind(date),
    env.DB
      .prepare(
        `INSERT INTO derby_entries (id, contest_date, lang, slot, topic_id, body, model_name, badge, vote_count, publish_at, created_at)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 0)`,
      )
      .bind(id, date, lang, slot, o.body ?? BODY[lang], model, badge, votes, slotStart(date, slot)),
  ]);
  return id;
}
