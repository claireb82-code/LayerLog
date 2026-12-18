import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { getUser } from "../db/repo";
import type { PublicUser } from "../types";
import { SESSION_COOKIE, createSessionToken, sessionSecret, verifySessionToken } from "./session";

export class UnauthorizedError extends Error {
  constructor() {
    super("Not signed in");
    this.name = "UnauthorizedError";
  }
}

/** The signed-in user, or null. Checks the signature, the user still exists, and the session epoch. */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const claims = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value, sessionSecret());
  if (!claims) return null;
  const user = await getUser(claims.userId);
  if (!user || user.sessionEpoch !== claims.epoch) return null;
  return { id: user.id, email: user.email, name: user.name };
});

/** Call at the top of every server action and route handler (the proxy alone is not enough). */
export async function requireUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function startSession(userId: string, epoch: number): Promise<void> {
  const secret = sessionSecret();
  if (!secret) throw new Error("SESSION_SECRET is not configured on the server.");
  const { token, expires } = await createSessionToken(secret, userId, epoch);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
