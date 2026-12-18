import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, authEnabled, sessionSecret, verifySessionToken } from "./session";

export class UnauthorizedError extends Error {
  constructor() {
    super("Not signed in");
    this.name = "UnauthorizedError";
  }
}

export async function isAuthenticated(): Promise<boolean> {
  if (!authEnabled()) return true;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, sessionSecret());
}

/** Call at the top of every server action and route handler (the proxy alone is not enough). */
export async function requireAuth(): Promise<void> {
  if (!(await isAuthenticated())) throw new UnauthorizedError();
}
