// CLI: price an M1 window from the indexed data.
//   pnpm price-m1 [--start 2026-12-03T15:00:00Z] [--minutes 60] [--universe sol_usdc]
import { sql } from "./db/client.ts";
import { priceM1 } from "./m1/model.ts";
import { UNIVERSES } from "./m1/counts.ts";

const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const HOUR = 3_600_000;
const start = arg("start") ? new Date(arg("start")!) : new Date(Math.ceil(Date.now() / HOUR) * HOUR);
const end = new Date(start.getTime() + Number(arg("minutes") ?? 60) * 60_000);
const names = arg("universe") ? [arg("universe")!] : Object.keys(UNIVERSES);
for (const name of names) {
  const p = await priceM1({ start, end, universe: UNIVERSES[name]! });
  console.log(
    `${name.padEnd(20)} μ=${p.mu.toFixed(1)} sd=${p.sd.toFixed(1)} m̂=${p.mHat.toFixed(2)} eWin=${p.eWin.toFixed(1)} ` +
      `line=${p.line} P0=${p.p0.toFixed(3)} q=[${p.quartiles}] days=${p.daysUsed}` + (p.warnings.length ? `  ⚠ ${p.warnings.join("; ")}` : ""),
  );
}
await sql.end();
