/**
 * Per-user sessions. The cookie is `v2.<userId>.<epoch>.<expiresMs>.<hmac>` where
 * hmac = HMAC-SHA256(SESSION_SECRET, everything before it). `epoch` is the user's
 * session epoch: bumping it (password change/reset) invalidates older cookies.
 * Uses Web Crypto so it runs in the proxy, route handlers and server actions alike.
 * The proxy only checks the signature; the server also checks the epoch against Redis.
 */
export const SESSION_COOKIE = "ll_session";
export const SESSION_DAYS = 90;

const enc = new TextEncoder();

function b64url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  // Local development only: never run production without a real secret.
  return process.env.NODE_ENV === "production" ? null : "layer-log-dev-secret";
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface SessionClaims {
  userId: string;
  epoch: number;
  expires: number;
}

export async function createSessionToken(
  secret: string,
  userId: string,
  epoch: number,
  now = Date.now(),
): Promise<{ token: string; expires: Date }> {
  if (!/^[a-z0-9]+$/i.test(userId)) throw new Error("Bad user id");
  const expires = now + SESSION_DAYS * 86_400_000;
  const payload = `v2.${userId}.${epoch}.${expires}`;
  return { token: `${payload}.${await hmac(secret, payload)}`, expires: new Date(expires) };
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string | null,
  now = Date.now(),
): Promise<SessionClaims | null> {
  if (!token || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 5 || parts[0] !== "v2") return null;
  const [, userId, epochS, expiresS, sig] = parts;
  const epoch = Number(epochS);
  const expires = Number(expiresS);
  if (!userId || !Number.isInteger(epoch) || !Number.isFinite(expires) || expires < now) return null;
  if (!safeEqual(sig, await hmac(secret, parts.slice(0, 4).join(".")))) return null;
  return { userId, epoch, expires };
}

/** Constant-time comparison of two short secrets (e.g. invite codes) via their HMACs. */
export async function secretMatches(input: string, expected: string): Promise<boolean> {
  const k = "secret-check";
  return safeEqual(await hmac(k, input), await hmac(k, expected));
}
