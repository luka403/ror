// Spike 3 (PLAN §9, Thu): count graduations in one past hour, two ways, and diff them.
//   A) on-chain: withdraw_authority history -> decode CompletePumpAmmMigrationEvent -> dedupe by mint
//   B) PumpPortal capture in Postgres (only meaningful if the listener ran through that hour)
//
// Usage: pnpm count-hour [--hour 2026-12-03T10:00:00Z] [--window-min 60]
// Default: the last complete UTC hour.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { quoteLabel } from "@ror/shared";
import { mainnetRpc } from "./rpc.ts";
import { classifySignatures, dedupeByMint, fetchBondingCurves, signaturesInRange } from "./pump/graduations.ts";
import { sql } from "./db/client.ts";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

const windowMin = Number(arg("window-min") ?? 60);
const startMs = arg("hour") ? Date.parse(arg("hour")!) : Math.floor(Date.now() / 3_600_000) * 3_600_000 - 3_600_000;
const fromSec = Math.floor(startMs / 1000);
const toSec = fromSec + windowMin * 60;
const label = new Date(startMs).toISOString();

const rpc = mainnetRpc();

console.log(`window [${label}, ${new Date(toSec * 1000).toISOString()})`);
const t0 = Date.now();
const sigs = await signaturesInRange(rpc, fromSec, toSec);
console.log(`withdraw_authority signatures in window: ${sigs.length} (${sigs.filter((s) => s.err).length} failed)`);

const classified = await classifySignatures(rpc, sigs, 4, (n) => console.log(`  fetched ${n}/${sigs.length}`));
const kinds: Record<string, number> = {};
for (const c of classified) kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
const grads = dedupeByMint(classified);
const rawMigrationEvents = classified.reduce((s, c) => s + c.graduations.length, 0);

const curves = await fetchBondingCurves(rpc, grads.map((g) => g.bondingCurve));
const quoteMix: Record<string, number> = {};
let mayhem = 0;
let unknownCurve = 0;
for (const g of grads) {
  quoteMix[quoteLabel(g.quoteMint)] = (quoteMix[quoteLabel(g.quoteMint)] ?? 0) + 1;
  const bc = curves.get(g.bondingCurve);
  if (bc == null) unknownCurve++;
  else if (bc.isMayhem) mayhem++;
}
const solOrUsdc = (g: (typeof grads)[number]) => ["SOL", "USDC"].includes(quoteLabel(g.quoteMint));
const notMayhem = (g: (typeof grads)[number]) => curves.get(g.bondingCurve)?.isMayhem === false;
// Candidate M1 universes; which one a market uses is fixed in its spec.
const universes = {
  all: grads.length,
  solOrUsdcQuote: grads.filter(solOrUsdc).length,
  notMayhem: grads.filter(notMayhem).length,
  solOrUsdcNotMayhem: grads.filter((g) => solOrUsdc(g) && notMayhem(g)).length,
};

// Way B: PumpPortal capture. Compare mint sets; PumpPortal timestamps are receive times, so
// allow 60 s of slack at the window edges and report edge cases separately.
const ppRows = await sql<{ mint: string; received_at: Date }[]>`
  select mint, min(received_at) as received_at from pp_migrations
  where received_at >= ${new Date(startMs - 60_000)} and received_at < ${new Date(toSec * 1000 + 60_000)}
  group by mint`;
const [coverage] = await sql<{ covered: boolean }[]>`
  select exists (
    select 1 from listener_sessions
    where started_at <= ${new Date(startMs)} and coalesce(ended_at, now()) >= ${new Date(toSec * 1000)}
  ) as covered`;
const chainMints = new Set(grads.map((g) => g.mint));
const ppInside = ppRows.filter((r) => r.received_at.getTime() >= startMs && r.received_at.getTime() < toSec * 1000);
const ppMints = new Set(ppRows.map((r) => r.mint));
const onlyChain = grads.filter((g) => !ppMints.has(g.mint)).map((g) => ({ mint: g.mint, blockTime: new Date(g.blockTime * 1000).toISOString(), sig: g.signature }));
const onlyPp = ppInside.filter((r) => !chainMints.has(r.mint)).map((r) => ({ mint: r.mint, receivedAt: r.received_at.toISOString() }));

const report = {
  window: { start: label, end: new Date(toSec * 1000).toISOString() },
  chain: {
    signatures: sigs.length,
    kinds,
    rawMigrationEvents,
    distinctMints: grads.length,
    duplicateMigrations: rawMigrationEvents - grads.length,
    quoteMix,
    mayhem,
    unknownCurve,
    universes,
    otherSignatures: classified.filter((c) => c.kind === "other").map((c) => c.signature),
    withCreatePoolEvent: grads.filter((g) => g.createPool).length,
  },
  pumpportal: {
    listenerCoveredWholeWindow: coverage?.covered ?? false,
    migrationsInWindow: ppInside.length,
    onlyChain,
    onlyPumpPortal: onlyPp,
  },
  sample: grads.slice(0, 3).map((g) => ({
    mint: g.mint,
    pool: g.pool,
    sig: g.signature,
    quoteAmount: g.solAmount.toString(),
    mintAmount: g.mintAmount.toString(),
    poolBase: g.createPool?.poolBaseAmount.toString(),
    poolQuote: g.createPool?.poolQuoteAmount.toString(),
    creator: curves.get(g.bondingCurve)?.creator,
  })),
  tookSec: Math.round((Date.now() - t0) / 1000),
};

const outDir = resolve(import.meta.dirname, "../../../data/counts");
mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, `hour-${label.replace(/[:]/g, "")}.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, sample: undefined }, null, 2));
await sql.end();
