// pm-AMM (devnet) operations for the market authority: create+seed with a spec memo,
// resolve with an evidence memo, LP sweep, faucet top-ups. Proven by apps/spikes/pmammLifecycle.ts.
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ComputeBudgetProgram, Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, TransactionInstruction } from "@solana/web3.js";
import type { PmAmmClient as PmAmmClientT } from "@pm-amm/sdk";
import { MEMO_PROGRAM_ID, PM_AMM_DEVNET_FAUCET, PM_AMM_DEVNET_USDC, PM_AMM_PROGRAM_ID, marketIdFromSpecHash, memo } from "@ror/shared";

// @anchor-lang/core is CJS; load the SDK's CJS build (pm-AMM HACKATHON.md §6).
const require = createRequire(import.meta.url);
const { PmAmmClient } = require("@pm-amm/sdk") as typeof import("@pm-amm/sdk");
const { AnchorProvider, Wallet } = require("@anchor-lang/core") as typeof import("@anchor-lang/core");

const ROOT = resolve(import.meta.dirname, "../../../..");

export type Authority = { kp: Keypair; client: PmAmmClientT; conn: Connection };

export function loadAuthority(): Authority {
  const path = resolve(ROOT, process.env.DEVNET_KEYPAIR_PATH ?? "keys/devnet-authority.json");
  if (!existsSync(path)) throw new Error(`authority keypair missing at ${path} (run the pm-AMM spike once to create it)`);
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
  const conn = new Connection(process.env.DEVNET_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
  const provider = new AnchorProvider(conn, new Wallet(kp), { commitment: "confirmed" });
  return { kp, conn, client: PmAmmClient.fromProvider(provider, new PublicKey(PM_AMM_PROGRAM_ID), new PublicKey(PM_AMM_DEVNET_USDC)) };
}

export function memoIx(text: string, signer: PublicKey) {
  return new TransactionInstruction({
    programId: new PublicKey(MEMO_PROGRAM_ID),
    keys: [{ pubkey: signer, isSigner: true, isWritable: false }],
    data: Buffer.from(text, "utf8"),
  });
}

export function marketPdaForSpec(a: Authority, specHash: string) {
  const marketId = marketIdFromSpecHash(specHash);
  return { marketId, market: a.client.marketPda(marketId) };
}

/** One tx: CU limit + initializeMarket(P0) + depositLiquidity(seed) + Memo(spec hash). */
export async function createMarketForSpec(
  a: Authority,
  args: { specHash: string; name: string; endTs: number; initialPriceBps: number; seedUsdc: number },
) {
  const { marketId, market } = marketPdaForSpec(a, args.specHash);
  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }),
    await a.client.ix.initializeMarket({
      authority: a.kp.publicKey,
      marketId,
      endTs: args.endTs,
      name: args.name,
      initialPriceBps: args.initialPriceBps,
    }),
    await a.client.ix.depositLiquidity({ signer: a.kp.publicKey, market, amount: Math.round(args.seedUsdc * 1_000_000) }),
    memoIx(memo.spec(args.specHash), a.kp.publicKey),
  ];
  const signature = await a.client.sendIxs(ixs);
  return { signature, marketId, market };
}

/** One tx: resolveMarket(side) + Memo(evidence hash). */
export async function resolveWithEvidence(a: Authority, market: PublicKey, side: "yes" | "no", evidenceHash: string) {
  const ixs = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
    await a.client.ix.resolveMarket({ signer: a.kp.publicKey, market, side }),
    memoIx(memo.resolve(evidenceHash), a.kp.publicKey),
  ];
  return a.client.sendIxs(ixs);
}

/** Post-resolution LP recovery: claim_lp_residuals, then claim_winnings. Errors are tolerated per step. */
export async function sweepLp(a: Authority, market: PublicKey) {
  const out: Record<string, string> = {};
  for (const [name, fn] of [
    ["claimLpResiduals", () => a.client.send.claimLpResiduals(market)],
    ["claimWinnings", () => a.client.send.claimWinnings(market)],
  ] as const) {
    try {
      out[name] = await fn();
    } catch (e) {
      out[name] = `error: ${(e as Error).message.split("\n")[0]?.slice(0, 120)}`;
    }
  }
  return out;
}

export async function usdcBalance(a: Authority): Promise<number> {
  const accs = await a.conn.getParsedTokenAccountsByOwner(a.kp.publicKey, { mint: new PublicKey(PM_AMM_DEVNET_USDC) });
  return accs.value.reduce((s, x) => s + Number(x.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
}

export async function solBalance(a: Authority): Promise<number> {
  return (await a.conn.getBalance(a.kp.publicKey)) / LAMPORTS_PER_SOL;
}

/** 1,000 mUSDC per claim, one claim per wallet per hour. Returns true on success. */
export async function claimFaucet(a: Authority): Promise<boolean> {
  const res = await fetch(PM_AMM_DEVNET_FAUCET, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: a.kp.publicKey.toBase58() }),
  });
  return res.ok;
}
