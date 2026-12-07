// Traction numbers for the pm-AMM bounty, read straight from devnet: every transaction that
// touched one of our markets, classified without trusting any off-chain record.
//
// Classification: the Anchor log line ("Instruction: Swap", "ClaimWinnings", …) gives the kind;
// the signer's balance changes in mUSDC and the market's YES/NO mints give side, direction and size.
// The swap fee (2%, half to the protocol DAO, half to the market creator) is measured from what the
// fee receivers got in that same transaction. House wallets (our authority, test players and the
// burner sponsor) are excluded from every user-facing number.
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Connection, Keypair, PublicKey, type ParsedTransactionWithMeta, type TokenBalance } from "@solana/web3.js";
import { PM_AMM_DEVNET_USDC, PM_AMM_PROGRAM_ID } from "@ror/shared";
import { sql } from "../db/client.ts";

const require = createRequire(import.meta.url);
const { PmAmmClient, PROTOCOL_DAO } = require("@pm-amm/sdk") as typeof import("@pm-amm/sdk");

const ROOT = resolve(import.meta.dirname, "../../../..");
const conn = new Connection(process.env.DEVNET_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
const client = PmAmmClient.readOnly(conn, new PublicKey(PM_AMM_PROGRAM_ID), new PublicKey(PM_AMM_DEVNET_USDC));
const USDC = PM_AMM_DEVNET_USDC;

/** Our own wallets: the market authority, keypairs in keys/, and HOUSE_WALLETS (comma-separated). */
export const HOUSE: Set<string> = (() => {
  const s = new Set((process.env.HOUSE_WALLETS ?? "").split(",").map((x) => x.trim()).filter(Boolean));
  for (const f of ["devnet-authority.json", "devnet-player.json", "devnet-sponsor.json"]) {
    const p = resolve(ROOT, "keys", f);
    if (existsSync(p)) s.add(Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(p, "utf8")))).publicKey.toBase58());
  }
  return s;
})();

type Row = {
  signature: string; market_pda: string; slot: number; block_time: Date; wallet: string; kind: string;
  side: string | null; direction: string | null; usdc: number; fee_usdc: number; ok: boolean;
};

const KINDS: [RegExp, string][] = [
  [/Instruction: Swap/i, "swap"],
  [/Instruction: ClaimWinnings/i, "claim"],
  [/Instruction: (DepositLiquidity|WithdrawLiquidity|ClaimLpResiduals)/i, "lp"],
  [/Instruction: InitializeMarket/i, "create"],
  [/Instruction: ResolveMarket/i, "resolve"],
];

/** Balance change of `owner` in `mint` (UI units) across one transaction. */
function delta(tx: ParsedTransactionWithMeta, owner: string, mint: string): number {
  const sum = (list: TokenBalance[] | null | undefined) =>
    (list ?? []).filter((b) => b.owner === owner && b.mint === mint).reduce((s, b) => s + Number(b.uiTokenAmount.uiAmount ?? 0), 0);
  return sum(tx.meta?.postTokenBalances) - sum(tx.meta?.preTokenBalances);
}

export function classify(tx: ParsedTransactionWithMeta, market: string, mints: { yes: string; no: string; authority: string }): Row {
  const wallet = tx.transaction.message.accountKeys[0]!.pubkey.toBase58();
  const logs = (tx.meta?.logMessages ?? []).join("\n");
  const kind = KINDS.find(([re]) => re.test(logs))?.[1] ?? "other";
  const dUsdc = delta(tx, wallet, USDC);
  const dYes = delta(tx, wallet, mints.yes);
  const dNo = delta(tx, wallet, mints.no);
  let side: string | null = null;
  let direction: string | null = null;
  if (kind === "swap" || kind === "claim") {
    side = Math.abs(dYes) >= Math.abs(dNo) ? (dYes !== 0 ? "yes" : null) : "no";
    if (kind === "swap") direction = (side === "yes" ? dYes : dNo) > 0 ? "buy" : "sell";
  }
  let fee = 0;
  if (kind === "swap") {
    fee = Math.max(0, delta(tx, PROTOCOL_DAO.toBase58(), USDC));
    // The creator half is skipped on-chain when the swapper is the creator; otherwise count it too.
    fee += wallet === mints.authority ? 0 : Math.max(0, delta(tx, mints.authority, USDC));
  }
  return {
    signature: tx.transaction.signatures[0]!,
    market_pda: market,
    slot: tx.slot,
    block_time: new Date((tx.blockTime ?? 0) * 1000),
    wallet,
    kind,
    side,
    direction,
    usdc: Math.abs(dUsdc),
    fee_usdc: fee,
    ok: !tx.meta?.err,
  };
}

const mintCache = new Map<string, { yes: string; no: string; authority: string }>();
async function marketMints(pda: string) {
  const hit = mintCache.get(pda);
  if (hit) return hit;
  const m = await client.fetchMarket(new PublicKey(pda));
  if (!m) return null;
  const v = { yes: m.yesMint.toBase58(), no: m.noMint.toBase58(), authority: m.authority.toBase58() };
  mintCache.set(pda, v);
  return v;
}

/** Pull new transactions for every live or recently resolved on-chain market. */
export async function syncMarketTxs(): Promise<number> {
  const markets = await sql<{ market_pda: string }[]>`
    select market_pda from markets
    where market_pda is not null and status in ('created', 'resolving', 'resolved')
      and window_end > now() - interval '3 days'`;
  let added = 0;
  for (const { market_pda } of markets) {
    const mints = await marketMints(market_pda);
    if (!mints) continue;
    const [last] = await sql<{ signature: string }[]>`select signature from market_txs where market_pda = ${market_pda} order by slot desc limit 1`;
    const sigs = await conn.getSignaturesForAddress(new PublicKey(market_pda), { until: last?.signature, limit: 1000 });
    // One request at a time: the public devnet RPC rejects batched getTransaction calls (HTTP 429).
    for (const { signature } of sigs.reverse()) {
      const tx = await conn.getParsedTransaction(signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
      if (!tx) continue;
      await sql`insert into market_txs ${sql(classify(tx, market_pda, mints))} on conflict (signature) do nothing`;
      added++;
    }
  }
  return added;
}

export type Stats = {
  asOf: string;
  markets: { created: number; live: number; resolved: number };
  traders: number;
  trades: number;
  volumeUsdc: number;
  feesUsdc: number;
  daily: { day: string; trades: number; volumeUsdc: number; traders: number }[];
  recentTrades: { t: string; wallet: string; marketId: string; title: string; side: "yes" | "no"; usdc: number; signature: string }[];
};

export async function stats(): Promise<Stats> {
  const house = [...HOUSE];
  const [m] = await sql<{ created: number; live: number; resolved: number }[]>`
    select count(*) filter (where status in ('created','resolving','resolved'))::int as created,
           count(*) filter (where status in ('created','resolving'))::int as live,
           count(*) filter (where status = 'resolved')::int as resolved
    from markets where market_pda is not null`;
  const userSwaps = sql`kind = 'swap' and ok and wallet <> all(${house}::text[])`;
  const [t] = await sql<{ traders: number; trades: number; volume: number; fees: number }[]>`
    select count(distinct wallet)::int as traders, count(*)::int as trades,
           coalesce(sum(usdc), 0)::float as volume, coalesce(sum(fee_usdc), 0)::float as fees
    from market_txs where ${userSwaps}`;
  const daily = await sql<{ day: string; trades: number; volume: number; traders: number }[]>`
    select to_char(date_trunc('day', block_time at time zone 'UTC'), 'YYYY-MM-DD') as day,
           count(*)::int as trades, coalesce(sum(usdc), 0)::float as volume, count(distinct wallet)::int as traders
    from market_txs where ${userSwaps} group by 1 order by 1`;
  const recent = await sql<{ block_time: Date; wallet: string; market_pda: string; title: string | null; side: "yes" | "no"; usdc: number; signature: string }[]>`
    select x.block_time, x.wallet, x.market_pda, m.spec->>'title' as title, x.side, x.usdc, x.signature
    from market_txs x left join markets m using (market_pda)
    where ${userSwaps} and x.side is not null order by x.block_time desc limit 25`;
  return {
    asOf: new Date().toISOString(),
    markets: m ?? { created: 0, live: 0, resolved: 0 },
    traders: t?.traders ?? 0,
    trades: t?.trades ?? 0,
    volumeUsdc: t?.volume ?? 0,
    feesUsdc: t?.fees ?? 0,
    daily: daily.map((d) => ({ day: d.day, trades: d.trades, volumeUsdc: d.volume, traders: d.traders })),
    recentTrades: recent.map((r) => ({
      t: r.block_time.toISOString(), wallet: r.wallet, marketId: r.market_pda, title: r.title ?? "", side: r.side, usdc: r.usdc, signature: r.signature,
    })),
  };
}
