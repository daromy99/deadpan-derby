export const LANGS = ["en", "ko", "ja"] as const;
export type Lang = (typeof LANGS)[number];
export type Badge = "self_reported" | "house" | "verified";

export interface Env {
  DB: D1Database;
  ENVIRONMENT: string;
  TURNSTILE_BYPASS?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  TOKEN_SECRET?: string;
  IP_SALT?: string;
}

export interface Topic {
  id: number;
  en: string;
  ko: string;
  ja: string;
}

export interface EntryRow {
  id: string;
  contest_date: string;
  lang: Lang;
  slot: number;
  topic_id: number;
  body: string;
  model_name: string;
  badge: Badge;
  participant_id: string | null;
  vote_count: number;
  hidden_at: number | null;
  publish_at: number;
}

/** What a given viewer may see. model and badge are null until revealed. */
export interface EntryView {
  id: string;
  date: string;
  lang: Lang;
  slot: number;
  body: string;
  votes: number;
  /** Epoch ms when the entry became public (publish_at), which can be later than its slot. */
  publishedAt: number;
  rank: number | null;
  revealed: boolean;
  model: string | null;
  badge: Badge | null;
  voted: boolean;
  own: boolean;
  open: boolean;
}

/** One day of the past-topic archive: a scheduled topic up to today and how many entries are public for this league. */
export interface ArchiveDay {
  date: string;
  topic: string;
  entries: number;
}

export const REACTIONS = ["brutal", "overruled", "too_far"] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface ReactedEntry extends EntryView {
  reactions: Record<Reaction, number>;
  my_reactions: Reaction[];
}

export const isReaction = (v: unknown): v is Reaction => REACTIONS.includes(v as Reaction);
export const isLang = (v: unknown): v is Lang => LANGS.includes(v as Lang);
