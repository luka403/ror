// Live pm-AMM pool price for on-chain markets. Once a market is listed, THIS is its price: the
// model only sets the opening price, then trades move the pool (pm-AMM, L_eff = L0·√time-left).
import { createRequire } from "node:module";
import { Connection, PublicKey } from "@solana/web3.js";
import { PM_AMM_DEVNET_USDC, PM_AMM_PROGRAM_ID } from "@ror/shared";

const require = createRequire(import.meta.url);
const { PmAmmClient } = require("@pm-amm/sdk") as typeof import("@pm-amm/sdk");
const { i80f48ToNumber, capitalPhi } = require("@pm-amm/sdk/math") as typeof import("@pm-amm/sdk/math");

const conn = new Connection(process.env.DEVNET_RPC_URL ?? "https://api.devnet.solana.com", "confirmed");
const client = PmAmmClient.readOnly(conn, new PublicKey(PM_AMM_PROGRAM_ID), new PublicKey(PM_AMM_DEVNET_USDC));

export type PoolState = { yesPrice: number; resolved: boolean; winningSide: "YES" | "NO" | null; endTs: number; readAt: number };

const cache = new Map<string, { at: number; v: Promise<PoolState | null> }>();

async function read(pda: string): Promise<PoolState | null> {
  const m = await client.fetchMarket(new PublicKey(pda));
  if (!m) return null;
  const endTs = m.endTs.toNumber();
  // Reserves fit the curve for L_eff at lastAccrualTs; price is Φ((y − x) / L_eff) there.
  const lAcc = i80f48ToNumber(m.lZero) * Math.sqrt(Math.max(endTs - m.lastAccrualTs.toNumber(), 1));
  const winningSide = m.winningSide === 1 ? "YES" : m.winningSide === 2 ? "NO" : null;
  const yesPrice = m.resolved ? (winningSide === "YES" ? 1 : 0) : capitalPhi((i80f48ToNumber(m.reserveNo) - i80f48ToNumber(m.reserveYes)) / lAcc);
  if (!Number.isFinite(yesPrice)) return null; // empty pool (no liquidity): fall back to the model
  return { yesPrice, resolved: m.resolved, winningSide, endTs, readAt: Date.now() };
}

/** Pool state, cached for 5 s. Returns null if the RPC fails or the account is missing. */
export function poolState(pda: string): Promise<PoolState | null> {
  const hit = cache.get(pda);
  if (hit && Date.now() - hit.at < 5_000) return hit.v;
  const v = read(pda).catch((e) => {
    console.error(`pool ${pda.slice(0, 8)}: ${(e as Error).message}`);
    return null;
  });
  cache.set(pda, { at: Date.now(), v });
  return v;
}
