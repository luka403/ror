// CLI: `pnpm pyth` records the latest Pyth prices once; `pnpm pyth --backfill 48` fills the last 48 h.
import { backfillPyth, pythEnabled, recordPyth } from "./pyth/recorder.ts";
import { sql } from "./db/client.ts";

if (!pythEnabled()) {
  console.error("PYTH_API_KEY is not set. Get a free trial key at app.pyth.com and put it in .env.");
  process.exit(1);
}
const i = process.argv.indexOf("--backfill");
if (i > 0) console.log(`backfilled ${await backfillPyth(Number(process.argv[i + 1] ?? 48))} samples`);
else console.log(`recorded ${await recordPyth()} samples`);
await sql.end();
