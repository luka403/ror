"use client";
import Link from "next/link";
import { useWallet } from "@/lib/wallet";
import { shortKey } from "@/lib/api";
import { FaucetButton, WalletMenu } from "./WalletMenu";

export function Header() {
  const { publicKey, balances, status, error, kind, needsDevnet } = useWallet();
  const guest = kind === "guest";
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3.5">
        <Link href="/" className="text-xl font-black tracking-tight text-ink">
          RUG <span className="text-gray-300">or</span> <span className="text-yes">RUN</span>
        </Link>
        <nav className="hidden items-center gap-5 text-sm font-medium text-gray-500 sm:flex">
          <Link href="/" className="text-ink">Markets</Link>
          <Link href="/#how" className="hover:text-ink">How it works</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {needsDevnet ? (
            <span className="rounded-full bg-no-soft px-2.5 py-1 text-xs font-semibold text-no" title={error ?? undefined}>
              Switch to devnet
            </span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">Devnet</span>
          )}
          <div className="rounded-full border border-line px-3 py-1.5 text-right text-xs" title={error ?? (balances?.sol === 0 ? "No devnet SOL for fees yet" : undefined)}>
            {balances ? (
              <span className="font-semibold text-ink">
                {balances.usdc.toLocaleString(undefined, { maximumFractionDigits: 0 })} <span className="font-normal text-gray-400">mUSDC</span>
                {(balances.sol === 0 || error) && <span className="ml-1 text-amber-500">⚠</span>}
              </span>
            ) : status === "funding" ? (
              <span className="text-gray-500">{guest ? "Funding guest wallet…" : "Requesting mUSDC…"}</span>
            ) : status === "error" ? (
              <span className="text-amber-600">{guest ? "Faucet unavailable" : "Balance unavailable"}</span>
            ) : null}
            {status === "loading" && <span className="text-gray-400">…</span>}
          </div>
          {!guest && !needsDevnet && <FaucetButton className="hidden md:block" />}
          {guest && (
            <div className="hidden rounded-full bg-ink px-3 py-1.5 font-mono text-xs text-white sm:block">
              {publicKey ? `guest ${shortKey(publicKey.toBase58())}` : "guest"}
            </div>
          )}
          <WalletMenu />
        </div>
      </div>
    </header>
  );
}
