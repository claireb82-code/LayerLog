/** Rewrite every stored document at the current schemaVersion. `npm run migrate` */
import { storageMode } from "../src/lib/db/kv";
import { migrateAll } from "../src/lib/db/repo";

migrateAll()
  .then((r) => console.log(`Storage: ${storageMode()} — migrated ${r.entries} entries, ${r.resorts} resorts${r.settings ? ", settings" : ""}.`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
