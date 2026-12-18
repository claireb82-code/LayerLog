/**
 * Manage Layer Log accounts from the command line.
 *
 *   npm run users -- list
 *   npm run users -- add <email> [--name "Claire"]   create an account with a temporary password
 *   npm run users -- reset-password <email>          set a new temporary password, sign out all devices
 *   npm run users -- claim <email>                   give pre-accounts entries/settings to this user
 *
 * Temporary passwords are printed once; the user should change theirs in Settings.
 * Uses Upstash if KV_REST_API_URL/TOKEN are set (e.g. via `npx vercel env pull .env.local`).
 */
import { randomBytes } from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { storageMode } from "../src/lib/db/kv";
import { claimLegacyData, createUser, getUserByEmail, listEntries, listUsers, setPassword } from "../src/lib/db/repo";

const tempPassword = () => randomBytes(9).toString("base64url");

async function main() {
  const [cmd, email] = process.argv.slice(2);
  const nameIdx = process.argv.indexOf("--name");
  const name = nameIdx >= 0 ? process.argv[nameIdx + 1] : undefined;
  console.log(`Storage: ${storageMode()}`);

  switch (cmd) {
    case "list": {
      for (const u of await listUsers()) {
        console.log(`${u.email}${u.name ? ` (${u.name})` : ""} · ${(await listEntries(u.id)).length} entries · since ${u.createdAt.slice(0, 10)}`);
      }
      return;
    }
    case "add": {
      if (!email) throw new Error("Usage: users add <email> [--name NAME]");
      const pw = tempPassword();
      const u = await createUser({ email, name, passwordHash: await hashPassword(pw) });
      console.log(`Created ${u.email}. Temporary password: ${pw}`);
      return;
    }
    case "reset-password": {
      if (!email) throw new Error("Usage: users reset-password <email>");
      const u = await getUserByEmail(email);
      if (!u) throw new Error(`No user with email ${email}`);
      const pw = tempPassword();
      await setPassword(u.id, await hashPassword(pw));
      console.log(`Reset ${u.email}; all their devices are signed out. Temporary password: ${pw}`);
      return;
    }
    case "claim": {
      if (!email) throw new Error("Usage: users claim <email>");
      const u = await getUserByEmail(email);
      if (!u) throw new Error(`No user with email ${email}`);
      const r = await claimLegacyData(u.id);
      console.log(`Assigned ${r.entries} legacy entries${r.settings ? " and settings" : ""} to ${u.email}.`);
      return;
    }
    default:
      console.log("Commands: list | add <email> [--name NAME] | reset-password <email> | claim <email>");
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
