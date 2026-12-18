/**
 * Single shared-passcode auth. The session cookie is `v1.<expiresMs>.<hmac>` where
 * hmac = HMAC-SHA256(secret, "v1.<expiresMs>"). Uses Web Crypto so it runs in the
 * proxy, route handlers and server actions alike.
 */
export const SESSION_COOKIE = "ll_session";
export const SESSION_DAYS = 90;

const enc = new TextEncoder();

function b64url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The passcode is optional: with no APP_PASSCODE set, the app is open to anyone with the URL. */
export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSCODE);
}

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET || process.env.APP_PASSCODE;
  if (!s) throw new Error("APP_PASSCODE is not set");
  return s;
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(secret: string, now = Date.now()): Promise<{ token: string; expires: Date }> {
  const expires = now + SESSION_DAYS * 86_400_000;
  const payload = `v1.${expires}`;
  return { token: `${payload}.${await hmac(secret, payload)}`, expires: new Date(expires) };
}

export async function verifySessionToken(token: string | undefined, secret: string, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const expires = Number(parts[1]);
  if (!Number.isFinite(expires) || expires < now) return false;
  return safeEqual(parts[2], await hmac(secret, `v1.${parts[1]}`));
}

/** Constant-time passcode check (compares HMACs so lengths don't leak). */
export async function passcodeMatches(input: string, expected: string): Promise<boolean> {
  const k = "passcode-check";
  return safeEqual(await hmac(k, input), await hmac(k, expected));
}
