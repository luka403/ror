// Engine loop for M1 (Graduation Pulse), PLAN §4 / §3:
//   generator: at H − 10 min, price [H, H+1h) and create+seed the market with a spec memo
//   resolver:  at end + 3 min, replay the window from public RPC, compare with the DB, and
//              resolve with an evidence memo only if both paths agree; otherwise hold
//   sweeper:   after resolution, recover LP funds (claim_lp_residuals + claim_winnings)
//   duels:     at each 4h block − 10 min, list every Phoenix duel at 50% (M3); resolve from
//              Phoenix mark candles at end + 3 min (DUELS_ONCHAIN=0 turns this off to save SOL)
//   treasury:  claim the mUSDC faucet hourly when low
//
//   pnpm engine                 run forever
//   pnpm engine --once          one tick (useful for testing)
//   pnpm engine --dry-run       price + build specs + evaluate, but send no transactions
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PublicKey } from "@solana/web3.js";
import { canonicalJson, countEventsSpec, duelReturnSpec, sha256Hex, specHash, type CountEventsSpec, type MarketSpec } from "@ror/shared";
import { sql } from "./db/client.ts";
import { mainnetRpc } from "./rpc.ts";
import { priceM1 } from "./m1/model.ts";
import { UNIVERSES } from "./m1/counts.ts";
import { buildM1Spec } from "./m1/spec.ts";
import { dbCountM1, replayM1 } from "./m1/evaluate.ts";
import { globalFingerprint } from "./pump/global.ts";
import { ALLOWLIST, DUELS } from "./board/board.ts";
import { buildDuelSpec, DUEL_HOURS, DUEL_END_MS, evaluateDuel } from "./m3/duel.ts";
import {
  claimFaucet,
  createMarketForSpec,
  loadAuthority,
  marketPdaForSpec,
  resolveWithEvidence,
  solBalance,
  sweepLp,
  usdcBalance,
  type Authority,
} from "./pmamm/client.ts";

const HOUR = 3_600_000;
const DRY = process.argv.includes("--dry-run");
const ONCE = process.argv.includes("--once");
const UNIVERSE_NAME = process.env.M1_UNIVERSE ?? "sol_usdc";
const SEED_CAP = Number(process.env.M1_SEED_CAP_USDC ?? 250);
const CREATE_LEAD_MS = Number(process.env.M1_CREATE_LEAD_MIN ?? 10) * 60_000;
const RESOLVE_DELAY_MS = 3 * 60_000;
const FALLBACK_AFTER_MS = 2 * HOUR;
const MIN_SOL = 0.05;
const GENERATOR = process.env.GIT_SHA ?? "dev";
const DUELS_ONCHAIN = process.env.DUELS_ONCHAIN !== "0";
const DUEL_SEED = Number(process.env.DUEL_SEED_USDC ?? 100);
const EVIDENCE_DIR = resolve(import.meta.dirname, "../../../data/evidence");

const rpc = mainnetRpc();
const log = (...a: unknown[]) => console.log(`[${new Date().toISOString()}]`, ...a);

let authority: Authority | null = null;
function auth(): Authority {
  authority ??= loadAuthority();
  return authority;
}

async function generate(now: number) {
  const universe = UNIVERSES[UNIVERSE_NAME];
  if (!universe) throw new Error(`unknown M1_UNIVERSE ${UNIVERSE_NAME}`);
  const start = Math.ceil(now / HOUR) * HOUR;
  if (now < start - CREATE_LEAD_MS) return;
  const end = start + HOUR;
  const [existing] = await sql`select 1 from markets where template = 'count_events' and window_start = ${new Date(start)} and window_end = ${new Date(end)}`;
  if (existing) return;

  const price = await priceM1({ start: new Date(start), end: new Date(end), now: new Date(now), universe });
  const spec = buildM1Spec(price, { globalFingerprint: await globalFingerprint(rpc), seedCapUsdc: SEED_CAP, generator: GENERATOR });
  const hash = specHash(spec);
  const a = auth();
  const { marketId, market } = marketPdaForSpec(a, hash);
  const blockers = price.warnings.filter((w) => /stale|clipped|outside listing band|not enough/.test(w));
  log(`M1 ${spec.shortName} μ=${price.mu.toFixed(1)} P0=${price.p0.toFixed(3)} seed=${spec.seed.usdc} ${blockers.length ? `HOLD: ${blockers.join("; ")}` : ""}`);
  if (DRY) {
    log(`[dry] spec ${hash} → market ${market.toBase58()} (id ${marketId})\n${JSON.stringify(spec, null, 2)}`);
    return;
  }

  await listMarket({
    hash, spec, template: "count_events", pricing: price, start, end, tradingEnd: end, initialPriceBps: price.initialPriceBps,
    blockers, marketId, market,
  });
}

/** Insert the spec row, then create + seed the pool unless held (blockers, low SOL or mUSDC). */
async function listMarket(x: {
  hash: string; spec: MarketSpec; template: string; pricing: unknown; start: number; end: number; tradingEnd: number;
  initialPriceBps: number; blockers: string[]; marketId: number; market: PublicKey;
}) {
  const { hash, spec, blockers, market } = x;
  const a = auth();
  await sql`
    insert into markets (spec_hash, template, market_id, market_pda, spec, pricing, window_start, window_end, trading_end, resolve_after, status, note)
    values (${hash}, ${x.template}, ${x.marketId}, ${market.toBase58()}, ${sql.json(spec as never)}, ${sql.json(x.pricing as never)},
            ${new Date(x.start)}, ${new Date(x.end)}, ${new Date(x.tradingEnd)}, ${new Date(x.end + RESOLVE_DELAY_MS)},
            ${blockers.length ? "held" : "planned"}, ${blockers.join("; ") || null})`;
  if (blockers.length) return;

  if ((await solBalance(a)) < MIN_SOL) {
    await sql`update markets set status = 'held', note = 'authority SOL below minimum' where spec_hash = ${hash}`;
    log(`HOLD: authority SOL < ${MIN_SOL}`);
    return;
  }
  if ((await usdcBalance(a)) < spec.seed.usdc) {
    await sql`update markets set status = 'held', note = 'treasury mUSDC below seed' where spec_hash = ${hash}`;
    log(`HOLD: mUSDC < seed ${spec.seed.usdc}`);
    return;
  }
  try {
    const { signature } = await createMarketForSpec(a, {
      specHash: hash,
      name: spec.shortName,
      endTs: Math.floor(x.tradingEnd / 1000),
      initialPriceBps: x.initialPriceBps,
      seedUsdc: spec.seed.usdc,
    });
    await sql`update markets set status = 'created', create_sig = ${signature}, created_at = now() where spec_hash = ${hash}`;
    log(`created ${market.toBase58()} ${spec.shortName} (${signature.slice(0, 16)}…)`);
  } catch (e) {
    await sql`update markets set status = 'failed', note = ${(e as Error).message.slice(0, 500)} where spec_hash = ${hash}`;
    log(`create failed: ${(e as Error).message.split("\n")[0]}`);
  }
}

async function generateDuels(now: number) {
  if (!DUELS_ONCHAIN) return;
  const block = DUEL_HOURS * HOUR;
  const start = Math.ceil(now / block) * block;
  if (now < start - CREATE_LEAD_MS) return;
  const end = start + block;
  for (const [aSym, bSym] of DUELS) {
    const A = ALLOWLIST.find((x) => x.symbol === aSym)!;
    const B = ALLOWLIST.find((x) => x.symbol === bSym)!;
    if (!A.phoenix || !B.phoenix) continue; // only duels that settle on Phoenix candles go on-chain
    const spec = buildDuelSpec({ symbol: A.symbol, phoenix: A.phoenix, mint: A.mint }, { symbol: B.symbol, phoenix: B.phoenix, mint: B.mint }, start, {
      seedUsdc: DUEL_SEED,
      generator: GENERATOR,
    });
    const hash = specHash(spec);
    const [existing] = await sql`select 1 from markets where spec_hash = ${hash}`;
    if (existing) continue;
    const { marketId, market } = marketPdaForSpec(auth(), hash);
    log(`M3 ${spec.shortName} P0=0.5 seed=${spec.seed.usdc}`);
    if (DRY) {
      log(`[dry] spec ${hash} → market ${market.toBase58()} (id ${marketId})`);
      continue;
    }
    await listMarket({
      hash, spec, template: "duel_return", pricing: { model: "duel_symmetric_v1", p0: 0.5 }, start, end,
      tradingEnd: end - DUEL_END_MS, initialPriceBps: 5000, blockers: [], marketId, market,
    });
  }
}

async function resolveDue(now: number) {
  const due = await sql<{ spec_hash: string; market_pda: string; spec: unknown; window_end: Date }[]>`
    select spec_hash, market_pda, spec, window_end from markets
    where status = 'created' and template in ('count_events', 'duel_return') and resolve_after <= ${new Date(now)}
    order by resolve_after limit 3`;
  for (const m of due) {
    const isDuel = (m.spec as { template?: string }).template === "duel_return";
    const spec: MarketSpec = isDuel ? duelReturnSpec.parse(m.spec) : countEventsSpec.parse(m.spec);
    let outcome: "YES" | "NO";
    let evidence: unknown;
    let evidenceHash: string;
    try {
      if (spec.template === "duel_return") {
        // One public source (Phoenix candles); evaluateDuel throws if a TWAP window is incomplete.
        ({ evidence, evidenceHash } = await evaluateDuel(spec, m.spec_hash));
        outcome = (evidence as { outcome: "YES" | "NO" }).outcome;
      } else {
      const replay = await replayM1(spec as CountEventsSpec, m.spec_hash, rpc);
      const dbCount = await dbCountM1(spec as CountEventsSpec);
      if (dbCount !== replay.evidence.count) {
        // Usually the indexer is still catching up on the window's tail: retry until the fallback deadline.
        if (now < m.window_end.getTime() + FALLBACK_AFTER_MS) {
          log(`resolve deferred for ${m.market_pda}: db=${dbCount} replay=${replay.evidence.count}`);
          continue;
        }
        await sql`update markets set status = 'held', note = ${`two-path mismatch: db=${dbCount} replay=${replay.evidence.count}`}, evidence = ${sql.json(replay.evidence as never)} where spec_hash = ${m.spec_hash}`;
        log(`HOLD ${m.market_pda}: db=${dbCount} replay=${replay.evidence.count}`);
        continue;
      }
      ({ evidence, evidenceHash } = replay);
      outcome = replay.evidence.outcome;
      }
    } catch (e) {
      if (now < m.window_end.getTime() + FALLBACK_AFTER_MS) {
        log(`resolve deferred for ${m.market_pda}: ${(e as Error).message.slice(0, 160)}`);
        continue;
      }
      // Spec rule: data unavailable at end + 2 h -> fallback outcome.
      outcome = spec.resolve.fallback;
      evidence = { v: 1, specHash: m.spec_hash, fallback: true, reason: (e as Error).message.slice(0, 500), outcome };
      evidenceHash = sha256Hex(canonicalJson(evidence));
    }
    mkdirSync(EVIDENCE_DIR, { recursive: true });
    writeFileSync(resolve(EVIDENCE_DIR, `${m.spec_hash}.json`), JSON.stringify(evidence, null, 2));
    if (DRY) {
      log(`[dry] would resolve ${m.market_pda} ${outcome} evidence=${evidenceHash}`);
      continue;
    }
    try {
      const sig = await resolveWithEvidence(auth(), new PublicKey(m.market_pda), outcome === "YES" ? "yes" : "no", evidenceHash);
      await sql`update markets set status = 'resolved', outcome = ${outcome}, evidence = ${sql.json(evidence as never)},
                evidence_hash = ${evidenceHash}, resolve_sig = ${sig}, resolved_at = now() where spec_hash = ${m.spec_hash}`;
      log(`resolved ${m.market_pda} ${outcome} (${sig.slice(0, 16)}…)`);
    } catch (e) {
      log(`resolve tx failed for ${m.market_pda}: ${(e as Error).message.split("\n")[0]}`);
    }
  }
}

async function sweep() {
  if (DRY) return;
  const rows = await sql<{ spec_hash: string; market_pda: string }[]>`
    select spec_hash, market_pda from markets where status = 'resolved' and lp_swept_at is null limit 3`;
  for (const r of rows) {
    const res = await sweepLp(auth(), new PublicKey(r.market_pda));
    await sql`update markets set lp_swept_at = now(), note = ${JSON.stringify(res)} where spec_hash = ${r.spec_hash}`;
    log(`swept ${r.market_pda}: ${JSON.stringify(res)}`);
  }
}

let lastFaucet = 0;
async function treasury(now: number) {
  if (DRY || now - lastFaucet < HOUR + 60_000) return;
  const a = auth();
  if ((await usdcBalance(a)) < 2_000) {
    const ok = await claimFaucet(a);
    log(`faucet claim ${ok ? "ok" : "refused"}`);
  }
  lastFaucet = now;
}

async function tick() {
  const now = Date.now();
  for (const [name, fn] of [
    ["generate", () => generate(now)],
    ["duels", () => generateDuels(now)],
    ["resolve", () => resolveDue(now)],
    ["sweep", () => sweep()],
    ["treasury", () => treasury(now)],
  ] as const) {
    try {
      await fn();
    } catch (e) {
      log(`${name} error: ${(e as Error).message.split("\n")[0]}`);
    }
  }
}

// A stray rejection from an SDK socket (e.g. RPC 429 / ECONNRESET) must not kill the loop.
process.on("unhandledRejection", (e) => log(`unhandled rejection: ${String((e as Error)?.message ?? e).split("\n")[0]}`));
process.on("uncaughtException", (e) => log(`uncaught exception: ${e.message.split("\n")[0]}`));

log(`engine start (universe=${UNIVERSE_NAME}${DRY ? ", dry-run" : ""})`);
if (ONCE) {
  await tick();
  await sql.end();
} else {
  for (;;) {
    await tick();
    await new Promise((r) => setTimeout(r, 30_000));
  }
}
