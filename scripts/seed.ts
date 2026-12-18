/**
 * Seed demo data so charts and predictions have something to show.
 *
 *   npm run seed -- --demo            add 10 fake entries (marked isDemo)
 *   npm run seed -- --demo --count 30 add 30
 *   npm run seed -- --purge           remove every demo entry
 *
 * Without --demo/--purge it only seeds the two starting resorts.
 * Writes to Upstash if KV_REST_API_URL/TOKEN are set (e.g. in .env.local), else to .data/dev-db.json.
 */
import { demoEntries } from "../src/lib/demo";
import { storageMode } from "../src/lib/db/kv";
import { deleteEntry, ensureSeedResorts, getSettings, listEntries, listResorts, putEntry } from "../src/lib/db/repo";

async function main() {
  const args = process.argv.slice(2);
  const demo = args.includes("--demo") || process.env.SEED_DEMO === "1";
  const purge = args.includes("--purge");
  const countIdx = args.indexOf("--count");
  const count = countIdx >= 0 ? Number(args[countIdx + 1]) : 10;
  console.log(`Storage: ${storageMode()}`);

  await ensureSeedResorts();
  const resorts = await listResorts();
  console.log(`Resorts: ${resorts.map((r) => r.name).join(", ")}`);

  if (purge) {
    const demoOnes = (await listEntries()).filter((e) => e.isDemo);
    for (const e of demoOnes) await deleteEntry(e.id);
    console.log(`Removed ${demoOnes.length} demo entries.`);
  }
  if (demo) {
    const settings = await getSettings();
    const entries = demoEntries(resorts, count, Date.now() % 100000, settings);
    for (const e of entries) await putEntry(e);
    console.log(`Added ${entries.length} demo entries (remove with --purge).`);
  }
  if (!demo && !purge) console.log("No --demo flag given: only resorts were seeded.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
