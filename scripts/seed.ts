/**
 * Seed demo data so charts and predictions have something to show.
 *
 *   npm run seed -- --demo --user you@example.com             add 10 fake entries for that user
 *   npm run seed -- --demo --user you@example.com --count 30  add 30
 *   npm run seed -- --purge --user you@example.com            remove that user's demo entries
 *
 * Without --demo/--purge it only seeds the two starting resorts.
 * Writes to Upstash if KV_REST_API_URL/TOKEN are set (e.g. in .env.local), else to .data/dev-db.json.
 */
import { demoEntries } from "../src/lib/demo";
import { storageMode } from "../src/lib/db/kv";
import {
  deleteEntry,
  ensureSeedResorts,
  getSettings,
  getUserByEmail,
  listEntries,
  listResorts,
  putEntry,
} from "../src/lib/db/repo";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const demo = process.argv.includes("--demo");
  const purge = process.argv.includes("--purge");
  const count = Number(arg("--count") ?? 10);
  console.log(`Storage: ${storageMode()}`);

  await ensureSeedResorts();
  const resorts = await listResorts();
  console.log(`Resorts: ${resorts.map((r) => r.name).join(", ")}`);
  if (!demo && !purge) return console.log("No --demo or --purge flag given: only resorts were seeded.");

  const email = arg("--user");
  if (!email) throw new Error("Pass --user <email> (create the account first: npm run users -- add <email>)");
  const user = await getUserByEmail(email);
  if (!user) throw new Error(`No user with email ${email}`);

  if (purge) {
    const demoOnes = (await listEntries(user.id)).filter((e) => e.isDemo);
    for (const e of demoOnes) await deleteEntry(user.id, e.id);
    console.log(`Removed ${demoOnes.length} demo entries for ${user.email}.`);
  }
  if (demo) {
    const settings = await getSettings(user.id);
    const entries = demoEntries(resorts, count, Date.now() % 100000, settings, undefined, user.id);
    for (const e of entries) await putEntry(e);
    console.log(`Added ${entries.length} demo entries for ${user.email} (remove with --purge).`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
