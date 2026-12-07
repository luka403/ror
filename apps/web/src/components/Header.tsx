"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useWallet } from "@/lib/wallet";
import { shortKey } from "@/lib/api";
import { FaucetButton, WalletMenu } from "./WalletMenu";

// usePathname() must sit under <Suspense>, or `next build` fails to prerender /m/[id].
function NavLinks({ path }: { path: string | null }) {
  const nav = (href: string) => (path === href ? "text-ink" : "hover:text-ink");
  return (
    <nav className="flex shrink-0 items-center gap-3 text-sm font-medium text-gray-500 sm:gap-5">
      <Link href="/" className={nav("/")}>Markets</Link>
      <Link href="/stats" className={nav("/stats")}>Stats</Link>
      <Link href="/how" className={`hidden sm:inline ${nav("/how")}`}>How it works</Link>
    </nav>
  );
}

function ActiveNav() {
  return <NavLinks path={usePathname()} />;
}

export function Header() {
  const w = useWallet();
  // The Header hydrates inside <Suspense>, after the wallet provider has already started funding.
  // Render the server's "loading" view until mounted, or hydration sees different text.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const error = mounted ? w.error : null;
  const publicKey = mounted ? w.publicKey : null;
  const balances = mounted ? w.balances : null;
  const status = mounted ? w.status : "loading";
  const needsDevnet = mounted && w.needsDevnet;
  const guest = !mounted || w.kind === "guest";
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 sm:gap-x-6">
        <Link href="/" className="shrink-0 whitespace-nowrap text-xl font-black tracking-tight text-ink">
          RUG <span className="text-gray-300">or</span> <span className="text-yes">RUN</span>
        </Link>
        <Suspense fallback={<NavLinks path={null} />}>
          <ActiveNav />
        </Suspense>
        <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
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
