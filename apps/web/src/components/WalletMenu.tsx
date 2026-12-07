"use client";
// Header wallet control: "Connect wallet" menu while on the guest wallet, account menu once connected.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useWallet } from "@/lib/wallet";
import { shortKey } from "@/lib/api";
import { SOLFLARE_URL, isSolflare } from "@/lib/standardWallet";

export function FaucetButton({ className = "" }: { className?: string }) {
  const { fund, status } = useWallet();
  const busy = status === "funding";
  return (
    <button
      onClick={fund}
      disabled={busy}
      className={`rounded-full border border-yes/30 bg-yes-soft px-3 py-1.5 text-xs font-semibold text-yes transition hover:border-yes disabled:opacity-60 ${className}`}
    >
      {busy ? "Requesting mUSDC…" : "Get 1,000 test mUSDC"}
    </button>
  );
}

function Dropdown({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.parentElement?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} role="menu" className="absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-line bg-white p-2 text-sm shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
      {children}
    </div>
  );
}

export function WalletMenu() {
  const { kind, wallets, connect, connecting, connectError, disconnect, publicKey, walletName, walletIcon, needsDevnet, error } = useWallet();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  if (kind === "external") {
    const address = publicKey?.toBase58() ?? "";
    return (
      <div className="relative">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 rounded-full bg-ink px-3 py-1.5 font-mono text-xs text-white"
          aria-haspopup="menu"
          aria-expanded={open}
        >
          {walletIcon && <img src={walletIcon} alt="" className="h-4 w-4 rounded" />}
          <span className="hidden font-sans font-semibold sm:inline">{walletName}</span>
          {shortKey(address)}
        </button>
        <Dropdown open={open} onClose={close}>
          <div className="px-2 py-1.5">
            <div className="font-semibold text-ink">{walletName}</div>
            <div className="break-all font-mono text-xs text-gray-500">{address}</div>
          </div>
          {needsDevnet ? (
            <p className="mx-2 my-1.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-700">
              This wallet is not on Solana devnet. Switch its network to devnet to trade; the app updates on its own.
            </p>
          ) : (
            <FaucetButton className="mx-2 my-1.5 w-[calc(100%-1rem)] md:hidden" />
          )}
          {error && !needsDevnet && <p className="px-2 py-1.5 text-xs text-amber-600">{error}</p>}
          <button
            onClick={() => {
              close();
              void disconnect();
            }}
            className="w-full rounded-lg px-2 py-2 text-left font-medium text-no hover:bg-no-soft"
          >
            Disconnect (back to guest)
          </button>
        </Dropdown>
      </div>
    );
  }

  const busy = connecting !== null;
  const hasSolflare = wallets.some(isSolflare);
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={busy}
        className="whitespace-nowrap rounded-full bg-yes px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-70"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {busy ? "Connecting…" : "Connect wallet"}
      </button>
      <Dropdown open={open} onClose={close}>
        <div className="px-2 pb-1 pt-1.5 text-xs font-medium text-gray-400">Devnet wallets</div>
        {!hasSolflare && wallets.length > 0 && (
          <a
            href={SOLFLARE_URL}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between rounded-lg px-2 py-2 font-medium text-ink hover:bg-gray-50"
          >
            Solflare <span className="text-xs font-normal text-yes">Install ↗</span>
          </a>
        )}
        {wallets.map((w) => (
          <button
            key={w.name}
            role="menuitem"
            disabled={busy}
            onClick={async () => {
              if (await connect(w)) close();
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left font-medium text-ink hover:bg-gray-50 disabled:opacity-60"
          >
            <img src={w.icon} alt="" className="h-5 w-5 rounded" />
            {w.name}
            {connecting === w.name && <span className="ml-auto text-xs font-normal text-gray-400">Approve in wallet…</span>}
          </button>
        ))}
        {wallets.length === 0 && (
          <p className="px-2 py-1.5 text-xs leading-relaxed text-gray-500">
            No Solana wallet found in this browser. Install{" "}
            <a href={SOLFLARE_URL} target="_blank" rel="noreferrer" className="text-yes underline">
              Solflare
            </a>{" "}
            and reload, or keep trading with the guest wallet.
          </p>
        )}
        {connectError && <p className="px-2 py-1.5 text-xs text-no">{connectError}</p>}
      </Dropdown>
    </div>
  );
}
