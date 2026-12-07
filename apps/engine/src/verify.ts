// Independent verifier for Rug or Run markets. Needs only public RPC and the published spec.
//
//   pnpm verify --spec spec.json                      replay the spec, print outcome + evidence hash
//   pnpm verify --market <devnet market PDA> [--spec spec.json]
//        also checks: the create tx memo commits to this spec, the market id is derived from it,
//        the resolve tx memo commits to the same evidence we recompute, and the on-chain side matches.
// Without --spec, the spec is read from the local DB (our published copy).
// Works for both templates: count_events (pump.fun graduations, replayed from mainnet RPC) and
// duel_return (Phoenix mark-price candles, re-fetched from Phoenix's public API).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Connection, PublicKey } from "@solana/web3.js";
import { marketIdFromSpecHash, marketSpec, PM_AMM_DEVNET_USDC, PM_AMM_PROGRAM_ID, specHash } from "@ror/shared";
import { mainnetRpc } from "./rpc.ts";
import { replayM1 } from "./m1/evaluate.ts";
import { evaluateDuel } from "./m3/duel.ts";
import { sql } from "./db/client.ts";

const require = createRequire(import.meta.url);
const { PmAmmClient } = require("@pm-amm/sdk") as typeof import("@pm-amm/sdk");

const arg = (n: string) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : undefined; };
const ok = (b: boolean) => (b ? "✓" : "✗");
let failures = 0;
const check = (label: string, pass: boolean, detail = "") => {
  if (!pass) failures++;
  console.log(`${ok(pass)} ${label}${detail ? `  ${detail}` : ""}`);
};

async function memosOf(conn: Connection, address: PublicKey) {
  const sigs = await conn.getSignaturesForAddress(address, { limit: 1000 });
  const out: { kind: string; hash: string; signature: string }[] = [];
  for (const s of sigs.reverse()) {
    if (s.err) continue;
    const tx = await conn.getTransaction(s.signature, { maxSupportedTransactionVersion: 1 as 0, commitment: "confirmed" });
    for (const line of tx?.meta?.logMessages ?? []) {
      const m = line.match(/ror:v1:(spec|resolve):([0-9a-f]{64})/);
      if (m) out.push({ kind: m[1]!, hash: m[2]!, signature: s.signature });
    }
  }
  return out;
}

const marketArg = arg("market");
let rawSpec: unknown;
if (arg("spec")) rawSpec = JSON.parse(readFileSync(arg("spec")!, "utf8"));
else if (marketArg) {
  const [row] = await sql<{ spec: unknown }[]>`select spec from markets where market_pda = ${marketArg}`;
  if (!row) throw new Error("spec not found locally; pass --spec <file>");
  rawSpec = row.spec;
} else throw new Error("pass --spec <file> and/or --market <pda>");

const spec = marketSpec.parse(rawSpec);
if (spec.template === "cohort_survival") throw new Error("cohort markets are not live; nothing to verify");
const hash = specHash(spec);
console.log(`spec ${hash}\n  ${spec.title}`);

let memos: Awaited<ReturnType<typeof memosOf>> = [];
let onChain: { resolved: boolean; winningSide: number; marketId: string } | null = null;
if (marketArg) {
  const conn = new Connection(process.env.DEVNET_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
  const client = PmAmmClient.readOnly(conn, new PublicKey(PM_AMM_PROGRAM_ID), new PublicKey(PM_AMM_DEVNET_USDC));
  const market = new PublicKey(marketArg);
  const m = await client.fetchMarket(market);
  if (!m) throw new Error("market account not found on devnet");
  onChain = { resolved: m.resolved, winningSide: m.winningSide, marketId: m.marketId.toString() };
  check("market id = first 48 bits of spec hash", m.marketId.toString() === String(marketIdFromSpecHash(hash)), `on-chain ${m.marketId}`);
  check("market PDA derives from that id", client.marketPda(marketIdFromSpecHash(hash)).equals(market));
  check("on-chain end_ts = spec trading close", m.endTs.toNumber() === Math.floor(Date.parse(spec.trading.endTs) / 1000));
  memos = await memosOf(conn, market);
  const specMemo = memos.find((x) => x.kind === "spec");
  check("create tx memo commits to this spec", specMemo?.hash === hash, specMemo ? `tx ${specMemo.signature.slice(0, 16)}…` : "no spec memo");
}

const now = Date.now();
if (now < Date.parse(spec.window.end)) {
  console.log(`window still open (ends ${spec.window.end}); nothing to replay yet`);
} else {
  let evidenceHash: string;
  let outcome: "YES" | "NO";
  if (spec.template === "duel_return") {
    const r = await evaluateDuel(spec, hash);
    for (const l of r.evidence.legs)
      console.log(`${l.symbol.padEnd(9)} ref ${l.ref.twap.toPrecision(6)} (${l.ref.bars.length} bars)  end ${l.end.twap.toPrecision(6)} (${l.end.bars.length} bars)  ret ${(l.ret * 100).toFixed(3)}%`);
    console.log(`diff ${(r.evidence.diff * 100).toFixed(3)} pts; rule diff ${r.evidence.rule.op} ${r.evidence.rule.line} → ${r.evidence.outcome}`);
    ({ evidenceHash } = r);
    outcome = r.evidence.outcome;
  } else {
    const rpc = mainnetRpc();
    const { evidence, evidenceHash: h } = await replayM1(spec, hash, rpc);
    console.log(`replay: ${evidence.signaturesScanned} withdraw_authority txs ${JSON.stringify(evidence.txKinds)}`);
    console.log(`        counted ${evidence.count} (excluded ${evidence.excluded.length}); rule count ${evidence.rule.op} ${evidence.rule.line} → ${evidence.outcome}`);
    evidenceHash = h;
    outcome = evidence.outcome;
  }
  console.log(`evidence ${evidenceHash}`);
  if (marketArg) {
    const resolveMemo = memos.find((x) => x.kind === "resolve");
    check("resolve tx memo = recomputed evidence hash", resolveMemo?.hash === evidenceHash, resolveMemo ? "" : "no resolve memo yet");
    if (onChain?.resolved) {
      // pm-AMM Side: 1 = YES, 2 = NO (0 = unresolved).
      const side = onChain.winningSide === 1 ? "YES" : onChain.winningSide === 2 ? "NO" : `?${onChain.winningSide}`;
      check("on-chain winning side = recomputed outcome", side === outcome, `on-chain ${side}`);
    }
  }
}
await sql.end();
process.exit(failures ? 1 : 0);
