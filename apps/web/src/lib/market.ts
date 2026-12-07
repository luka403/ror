"use client";
// On-chain pm-AMM market state + the viewer's position, read straight from devnet.
import { useCallback, useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { i80f48ToNumber, estimateSwapOutput, capitalPhi, phi } from "@pm-amm/sdk/math";
import type { PmAmmClient } from "@pm-amm/sdk";
import { useWallet } from "./wallet";

export type MarketState = {
  yesPrice: number;
  endTs: number;
  resolved: boolean;
  winningSide: "YES" | "NO" | null;
  reserveYes: number;
  reserveNo: number;
  lEff: number;
  position: { yes: number; no: number } | null;
};

/**
 * Stored reserves sit on the curve for L_eff at lastAccrualTs, not at now. Before a swap the program
 * accrues: price (u = (y − x) / L) stays, reserves move onto the curve for L_eff at now. Do the same
 * here, or estimateSwapOutput (which assumes the reserves fit lEff) can overquote by 5×, and the
 * min-out we derive from it makes every swap fail. Checked against a real devnet swap: 2.196829
 * quoted vs 2.196832 received.
 */
export function accrue(x: number, y: number, lZero: number, endTs: number, lastAccrualTs: number, now: number) {
  const lAcc = lZero * Math.sqrt(Math.max(endTs - lastAccrualTs, 1));
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const u = (y - x) / lAcc;
  const yNow = lEff * (u * capitalPhi(u) + phi(u));
  return { x: yNow - u * lEff, y: yNow, lEff, price: capitalPhi(u) };
}

export function quoteBuy(s: MarketState, side: "yes" | "no", usdc: number) {
  // estimateSwapOutput is fee-unaware: 2% of the USDC leg goes to fees first.
  const est = estimateSwapOutput(s.reserveYes, s.reserveNo, s.lEff, usdc * 1e6 * 0.98, side);
  return { shares: est.output / 1e6, priceAfter: est.priceAfter, minOut: Math.floor(est.output * 0.97) };
}

async function readState(client: PmAmmClient, market: PublicKey, owner: PublicKey | null): Promise<MarketState | null> {
  const m = await client.fetchMarket(market);
  if (!m) return null;
  const now = Math.floor(Date.now() / 1000);
  const endTs = m.endTs.toNumber();
  const { x, y, lEff, price } = accrue(
    i80f48ToNumber(m.reserveYes),
    i80f48ToNumber(m.reserveNo),
    i80f48ToNumber(m.lZero),
    endTs,
    m.lastAccrualTs.toNumber(),
    now,
  );
  let position: MarketState["position"] = null;
  if (owner) {
    const bal = async (mint: PublicKey) =>
      client.connection
        .getTokenAccountBalance(getAssociatedTokenAddressSync(mint, owner))
        .then((b) => Number(b.value.uiAmount ?? 0))
        .catch(() => 0);
    const [yes, no] = await Promise.all([bal(client.yesMint(market)), bal(client.noMint(market))]);
    position = { yes, no };
  }
  return {
    yesPrice: price,
    endTs,
    resolved: m.resolved,
    winningSide: m.winningSide === 1 ? "YES" : m.winningSide === 2 ? "NO" : null,
    reserveYes: x,
    reserveNo: y,
    lEff,
    position,
  };
}

export function useMarketState(pda: string | null, ms = 8_000) {
  const { client, publicKey } = useWallet();
  const [state, setState] = useState<MarketState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!client || !pda) return;
    try {
      setState(await readState(client, new PublicKey(pda), publicKey));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [client, pda, publicKey]);
  useEffect(() => {
    load();
    const t = setInterval(load, ms);
    return () => clearInterval(t);
  }, [load, ms]);
  return { state, error, reload: load };
}
