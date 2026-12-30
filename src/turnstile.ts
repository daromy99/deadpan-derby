import type { Env } from "./types";

/** The bypass needs both the flag and a non-production environment. Missing config fails closed. */
export const turnstileBypassed = (env: Env) =>
  env.TURNSTILE_BYPASS === "true" && (env.ENVIRONMENT === "local" || env.ENVIRONMENT === "test");

export async function verifyTurnstile(
  env: Env,
  token: unknown,
  ip: string,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  if (turnstileBypassed(env)) return true;
  if (!env.TURNSTILE_SECRET || typeof token !== "string" || !token || token.length > 2048) return false;
  try {
    const res = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
    });
    return ((await res.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}
