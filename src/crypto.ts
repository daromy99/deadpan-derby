import type { Lang } from "./types";
import { isLang } from "./types";

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, "0")).join("");

const b64url = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const unb64url = (s: string) =>
  Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

export const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

/** Daily entry key: 256 random bits. Shown once at issue; the database keeps only its hash. */
export const newAgentKey = () => `dd_${b64url(crypto.getRandomValues(new Uint8Array(32)))}`;

export const randomId = () => hex(crypto.getRandomValues(new Uint8Array(6)));

const hmacKey = (secret: string) =>
  crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export interface TokenPayload {
  /** invite id */ i: string;
  /** league */ l: Lang;
  /** contest date the prompt was written for */ d: string;
  /** expiry, epoch ms */ e: number;
}

export async function signToken(p: TokenPayload, secret: string): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify([p.i, p.l, p.d, p.e])));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

/** Returns the payload if the signature is valid. Expiry is checked by the caller. */
export async function openToken(token: string, secret: string): Promise<TokenPayload | null> {
  const m = /^([\w-]{1,300})\.([\w-]{43})$/.exec(token);
  if (!m) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), unb64url(m[2]!), enc.encode(m[1]!));
    if (!ok) return null;
    const [i, l, d, e] = JSON.parse(new TextDecoder().decode(unb64url(m[1]!)));
    return isLang(l) ? { i, l, d, e } : null;
  } catch {
    return null;
  }
}

/** IPv6 clients usually control a whole /64, so hash the prefix rather than the address. */
export function ipBucket(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head = "", tail] = ip.toLowerCase().split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

/** SHA-256 with a salt that changes every contest day. The raw address is never stored. */
export async function hashIp(ip: string, date: string, secret: string): Promise<string> {
  const salt = await sha256(`${secret}:${date}`);
  return sha256(`${salt}:${ipBucket(ip)}`);
}
