"use client";
// Wallet context. The guest (burner) wallet is the default: a devnet keypair in localStorage, funded by
// the pm-AMM faucet, so the app works with zero clicks. A Wallet Standard wallet (Solflare first) can
// replace it until disconnect. DEVNET ONLY: one devnet Connection, and external signing requires solana:devnet.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Connection, PublicKey, type Keypair } from "@solana/web3.js";
import type { PmAmmClient } from "@pm-amm/sdk";
import { getWallets } from "@wallet-standard/app";
import type { WalletAccount } from "@wallet-standard/base";
import { StandardConnect, StandardDisconnect, StandardEvents } from "@wallet-standard/features";
import { DEVNET, type Balances, createBurnerClient, ensureFunded, fundBurner, getBalances, loadOrCreateBurner } from "./burner";
import {
  type SolanaWallet,
  createStandardClient,
  isSolanaWallet,
  onDevnet,
  sortWallets,
  standardAnchorWallet,
  walletErrorMessage,
} from "./standardWallet";

export const DEVNET_RPC = process.env.NEXT_PUBLIC_DEVNET_RPC ?? DEVNET.rpc;

type Status = "loading" | "funding" | "ready" | "error";

export type WalletState = {
  publicKey: PublicKey | null;
  client: PmAmmClient | null;
  connection: Connection;
  balances: Balances | null;
  status: Status;
  error: string | null;
  refresh: () => Promise<void>;
  /** "guest" = burner keypair, "external" = connected Wallet Standard wallet. */
  kind: "guest" | "external";
  /** Name and icon of the connected external wallet. */
  walletName: string | null;
  walletIcon: string | null;
  /** External wallet is connected but its account is not on solana:devnet (client is null). */
  needsDevnet: boolean;
  /** Solana Wallet Standard wallets found in this browser, Solflare first. */
  wallets: readonly SolanaWallet[];
  /** Name of the wallet whose connect popup is open. */
  connecting: string | null;
  connectError: string | null;
  /** Resolves true once connected; failures (e.g. a rejected popup) land in connectError. */
  connect: (wallet: SolanaWallet) => Promise<boolean>;
  disconnect: () => Promise<void>;
  /** Ask the faucet for test mUSDC for the connected external wallet. */
  fund: () => Promise<void>;
};

type External = { wallet: SolanaWallet; account: WalletAccount };

const Ctx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const connection = useMemo(() => new Connection(DEVNET_RPC, "confirmed"), []);

  // ---- guest (burner) ----
  const [kp, setKp] = useState<Keypair | null>(null);
  const [guestBalances, setGuestBalances] = useState<Balances | null>(null);
  const [guestStatus, setGuestStatus] = useState<Status>("loading");
  const [guestError, setGuestError] = useState<string | null>(null);

  useEffect(() => setKp(loadOrCreateBurner()), []);
  const guestClient = useMemo(() => (kp ? createBurnerClient(connection, kp) : null), [connection, kp]);

  useEffect(() => {
    if (!kp) return;
    let cancelled = false;
    setGuestStatus("funding");
    ensureFunded(connection, kp.publicKey).then(({ balances, fund }) => {
      if (cancelled) return;
      setGuestBalances(balances);
      if (fund && !fund.funded && (balances.sol === 0 || balances.usdc === 0)) {
        setGuestError(fund.reason);
        setGuestStatus("error");
      } else {
        setGuestError(balances.sol === 0 ? "no devnet SOL for fees yet (faucet SOL drip is paused)" : null);
        setGuestStatus("ready");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [connection, kp]);

  // ---- external (Wallet Standard) ----
  const [wallets, setWallets] = useState<SolanaWallet[]>([]);
  const [ext, setExt] = useState<External | null>(null);
  const extRef = useRef<External | null>(null);
  const [extBalances, setExtBalances] = useState<Balances | null>(null);
  const [extStatus, setExtStatus] = useState<Status>("loading");
  const [extError, setExtError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [connectError, setConnectError] = useState<string | null>(null);

  // The signer reads extRef at signing time, so it must change together with the state.
  const select = useCallback((next: External | null) => {
    extRef.current = next;
    setExt(next);
  }, []);

  // Discovery is browser-only; wallets may register before or after this runs.
  useEffect(() => {
    const api = getWallets();
    const sync = () => setWallets(sortWallets(api.get().filter(isSolanaWallet)));
    sync();
    const offRegister = api.on("register", sync);
    const offUnregister = api.on("unregister", (...gone) => {
      sync();
      if (extRef.current && gone.includes(extRef.current.wallet)) select(null);
    });
    return () => {
      offRegister();
      offUnregister();
    };
  }, [select]);

  const extWallet = ext?.wallet ?? null;
  const extAddress = ext?.account.address ?? null;

  // Account or cluster changes in the extension (e.g. switching to devnet) apply without a reload.
  useEffect(() => {
    if (!extWallet || !extAddress) return;
    const events = extWallet.features[StandardEvents];
    if (!events) return;
    return events.on("change", ({ accounts }) => {
      const list = accounts ?? extWallet.accounts;
      const next = list.find((a) => a.address === extAddress) ?? list[0];
      select(next ? { wallet: extWallet, account: next } : null);
    });
  }, [extWallet, extAddress, select]);

  useEffect(() => {
    if (!extAddress) return;
    let cancelled = false;
    setExtBalances(null);
    setExtError(null);
    setExtStatus("loading");
    getBalances(connection, new PublicKey(extAddress))
      .then((b) => {
        if (cancelled) return;
        setExtBalances(b);
        setExtStatus("ready");
      })
      .catch((e) => {
        if (cancelled) return;
        setExtError(`balance unavailable (${walletErrorMessage(e)})`);
        setExtStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [connection, extAddress]);

  const needsDevnet = !!ext && !onDevnet(ext.account);
  const extClient = useMemo(
    () =>
      ext && onDevnet(ext.account)
        ? createStandardClient(connection, standardAnchorWallet(ext.wallet, ext.account.address, () => extRef.current?.account ?? null))
        : null,
    [connection, ext],
  );
  const extPublicKey = useMemo(() => (extAddress ? new PublicKey(extAddress) : null), [extAddress]);

  const connect = useCallback(
    async (wallet: SolanaWallet) => {
      setConnecting(wallet.name);
      setConnectError(null);
      try {
        const { accounts } = await wallet.features[StandardConnect].connect();
        const account = accounts.find(onDevnet) ?? accounts.find((a) => a.chains.some((c) => c.startsWith("solana:"))) ?? accounts[0];
        if (!account) throw new Error(`${wallet.name} did not share an account`);
        select({ wallet, account });
        return true;
      } catch (e) {
        setConnectError(walletErrorMessage(e));
        return false;
      } finally {
        setConnecting(null);
      }
    },
    [select],
  );

  const disconnect = useCallback(async () => {
    const wallet = extRef.current?.wallet;
    select(null);
    setConnectError(null);
    try {
      await wallet?.features[StandardDisconnect]?.disconnect();
    } catch {
      // The app is already back on the guest wallet; a failed extension disconnect changes nothing here.
    }
  }, [select]);

  const fund = useCallback(async () => {
    const account = extRef.current?.account;
    if (!account || !onDevnet(account)) return;
    const owner = new PublicKey(account.address);
    setExtStatus("funding");
    setExtError(null);
    const res = await fundBurner(connection, owner);
    if (extRef.current?.account.address !== account.address) return;
    if (!res.funded) {
      const retry = res.retryAfterSecs ? ` (try again in ${Math.ceil(res.retryAfterSecs / 60)} min)` : "";
      setExtError(`${res.reason}${retry}`);
      setExtStatus("ready");
      return;
    }
    try {
      setExtBalances(await getBalances(connection, owner));
    } catch (e) {
      setExtError(`balance unavailable (${walletErrorMessage(e)})`);
    }
    setExtStatus("ready");
  }, [connection]);

  const refresh = useCallback(async () => {
    if (extAddress) setExtBalances(await getBalances(connection, new PublicKey(extAddress)));
    else if (kp) setGuestBalances(await getBalances(connection, kp.publicKey));
  }, [connection, kp, extAddress]);

  const external = !!ext;
  const error = external
    ? needsDevnet
      ? `Switch ${ext.wallet.name} to Solana devnet to trade`
      : (extError ?? (extBalances?.sol === 0 ? "no devnet SOL for fees in this wallet yet" : null))
    : guestError;

  return (
    <Ctx.Provider
      value={{
        publicKey: external ? extPublicKey : (kp?.publicKey ?? null),
        client: external ? extClient : guestClient,
        connection,
        balances: external ? extBalances : guestBalances,
        status: external ? extStatus : guestStatus,
        error,
        refresh,
        kind: external ? "external" : "guest",
        walletName: ext?.wallet.name ?? null,
        walletIcon: ext?.wallet.icon ?? null,
        needsDevnet,
        wallets,
        connecting,
        connectError,
        connect,
        disconnect,
        fund,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}
