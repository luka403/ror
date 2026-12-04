"use client";
// Guest (burner) wallet context: a devnet keypair in localStorage, funded by the pm-AMM faucet.
// DEVNET ONLY. Solflare adapter comes next (PLAN §6).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Connection, type Keypair, type PublicKey } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import { DEVNET, type Balances, createBurnerClient, ensureFunded, getBalances, loadOrCreateBurner } from "./burner";

export const DEVNET_RPC = process.env.NEXT_PUBLIC_DEVNET_RPC ?? DEVNET.rpc;

type WalletState = {
  publicKey: PublicKey | null;
  client: PmAmmClient | null;
  connection: Connection;
  balances: Balances | null;
  status: "loading" | "funding" | "ready" | "error";
  error: string | null;
  refresh: () => Promise<void>;
};

const Ctx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const connection = useMemo(() => new Connection(DEVNET_RPC, "confirmed"), []);
  const [kp, setKp] = useState<Keypair | null>(null);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [status, setStatus] = useState<WalletState["status"]>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setKp(loadOrCreateBurner()), []);
  const client = useMemo(() => (kp ? createBurnerClient(connection, kp) : null), [connection, kp]);

  useEffect(() => {
    if (!kp) return;
    let cancelled = false;
    setStatus("funding");
    ensureFunded(connection, kp.publicKey).then(({ balances, fund }) => {
      if (cancelled) return;
      setBalances(balances);
      if (fund && !fund.funded && (balances.sol === 0 || balances.usdc === 0)) {
        setError(fund.reason);
        setStatus("error");
      } else {
        setError(balances.sol === 0 ? "no devnet SOL for fees yet (faucet SOL drip is paused)" : null);
        setStatus("ready");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [connection, kp]);

  const refresh = useCallback(async () => {
    if (kp) setBalances(await getBalances(connection, kp.publicKey));
  }, [connection, kp]);

  return (
    <Ctx.Provider value={{ publicKey: kp?.publicKey ?? null, client, connection, balances, status, error, refresh }}>
      {children}
    </Ctx.Provider>
  );
}

export function useWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}
