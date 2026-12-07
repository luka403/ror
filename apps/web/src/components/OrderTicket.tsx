"use client";
// Order ticket. On-chain markets trade on pm-AMM devnet with the guest wallet; previews show the
// same ticket with live model prices but can't be submitted yet.
import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { cents, pct, solscanAccount, solscanTx, shortKey, type BoardMarket, type Outcome } from "@/lib/api";
import { xIntent } from "@/lib/share";
import { quoteBuy, useMarketState } from "@/lib/market";
import { useWallet } from "@/lib/wallet";

export function OrderTicket({ m, outcome, side, onSide }: { m: BoardMarket; outcome: Outcome; side: "yes" | "no"; onSide: (s: "yes" | "no") => void }) {
  const tradable = m.listing === "onchain" && !!m.onchain && outcome.primary;
  const { state, reload } = useMarketState(tradable ? m.onchain!.pda : null);
  const { client, balances, refresh, error: walletError } = useWallet();
  const [amount, setAmount] = useState(25);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; sig?: string } | null>(null);

  const yesPrice = state ? state.yesPrice : outcome.yes;
  const price = side === "yes" ? yesPrice : 1 - yesPrice;
  const q = state ? quoteBuy(state, side, amount) : null;
  const shares = q ? q.shares : (amount * 0.98) / Math.max(price, 0.01);
  const closed = Date.now() >= Date.parse(m.tradingEnd) || m.status === "closed" || m.status === "resolved";
  const isDuel = m.family === "duel";
  const sideLabel = (s: "yes" | "no") => (isDuel ? (s === "yes" ? m.outcomes[0]!.label : m.outcomes[1]!.label) : s === "yes" ? "Yes" : "No");

  async function submit() {
    if (!state || !client || !m.onchain) return;
    setBusy(true);
    setMsg(null);
    try {
      const sig = await client.send.swap(new PublicKey(m.onchain.pda), side === "yes" ? "usdcToYes" : "usdcToNo", Math.round(amount * 1e6), q!.minOut);
      setMsg({ ok: true, text: `Bought ${shares.toFixed(2)} ${sideLabel(side)}`, sig });
      await Promise.all([refresh(), reload()]);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message.split("\n")[0]!.slice(0, 160) });
    } finally {
      setBusy(false);
    }
  }

  async function claim() {
    if (!client || !m.onchain) return;
    setBusy(true);
    try {
      const sig = await client.send.claimWinnings(new PublicKey(m.onchain.pda));
      setMsg({ ok: true, text: "Claimed", sig });
      await Promise.all([refresh(), reload()]);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message.split("\n")[0]!.slice(0, 160) });
    } finally {
      setBusy(false);
    }
  }

  const pos = state?.position;
  return (
    <div className="rounded-2xl border border-line bg-white p-5 shadow-[0_2px_20px_rgba(0,0,0,0.05)]">
      <div className="text-sm text-gray-500">{isDuel ? "Pick the winner" : outcome.label}</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {(["yes", "no"] as const).map((s) => {
          const p = s === "yes" ? yesPrice : 1 - yesPrice;
          const active = side === s;
          const tone = s === "yes" ? (active ? "bg-yes text-white" : "bg-yes-soft text-yes") : active ? "bg-no text-white" : "bg-no-soft text-no";
          return (
            <button key={s} onClick={() => onSide(s)} className={`rounded-xl py-3 text-sm font-bold transition ${tone}`}>
              {sideLabel(s)} {cents(p)}
            </button>
          );
        })}
      </div>

      <label className="mt-5 block text-sm font-medium text-gray-700">
        Amount
        <div className="mt-1.5 flex items-center rounded-xl border border-line px-3 focus-within:border-gray-400">
          <input
            type="number"
            min={1}
            value={amount}
            onChange={(e) => setAmount(Math.max(1, Number(e.target.value) || 1))}
            className="w-full bg-transparent py-2.5 text-lg font-semibold text-ink outline-none"
          />
          <span className="text-sm text-gray-400">mUSDC</span>
        </div>
      </label>
      <div className="mt-2 flex gap-1.5">
        {[10, 25, 100, 250].map((v) => (
          <button key={v} onClick={() => setAmount(v)} className="flex-1 rounded-lg bg-gray-100 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-200">
            {v}
          </button>
        ))}
      </div>

      <dl className="mt-5 space-y-1.5 text-sm">
        <div className="flex justify-between">
          <dt className="text-gray-500">Avg price</dt>
          <dd className="font-medium">{cents(amount / Math.max(shares, 1e-9))}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-gray-500">Shares</dt>
          <dd className="font-medium">{shares.toFixed(2)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-gray-500">Payout if {sideLabel(side)}</dt>
          <dd className="font-semibold text-yes">
            {shares.toFixed(2)} mUSDC <span className="text-gray-400">(+{Math.round(Math.max(0, shares / amount - 1) * 100)}%)</span>
          </dd>
        </div>
      </dl>

      {tradable && state?.resolved ? (
        <button disabled={busy || !pos || pos.yes + pos.no === 0} onClick={claim} className="mt-5 w-full rounded-xl bg-ink py-3.5 font-bold text-white disabled:opacity-40">
          Claim winnings
        </button>
      ) : (
        <button
          disabled={!tradable || !state || busy || closed || !client || (balances?.usdc ?? 0) < amount}
          onClick={submit}
          className={`mt-5 w-full rounded-xl py-3.5 font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${side === "yes" ? "bg-yes" : "bg-no"}`}
        >
          {busy ? "Sending…" : closed ? "Trading closed" : `Buy ${sideLabel(side)}`}
        </button>
      )}

      {!tradable && !closed && (
        <p className="mt-3 rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-500">
          {m.listing === "preview"
            ? "Preview: these are live model prices. The market opens on pm-AMM devnet 10 minutes before the window, as soon as the generator's devnet wallet is funded."
            : "Only the listed line trades on-chain. The other rungs show the model's live probability."}
        </p>
      )}
      {tradable && walletError && <p className="mt-3 text-xs text-amber-600">{walletError}</p>}
      {pos && pos.yes + pos.no > 0 && (
        <div className="mt-4 rounded-lg bg-gray-50 p-3 text-sm">
          Your position: <b>{pos.yes.toFixed(2)}</b> {sideLabel("yes")} · <b>{pos.no.toFixed(2)}</b> {sideLabel("no")}
        </div>
      )}
      {msg && (
        <p className={`mt-3 text-xs ${msg.ok ? "text-yes" : "text-no"}`}>
          {msg.text}
          {msg.sig && (
            <a className="ml-1 underline" href={solscanTx(msg.sig, "devnet")} target="_blank" rel="noreferrer">
              view tx
            </a>
          )}
          {msg.ok && (
            <a
              className="ml-2 font-semibold underline"
              href={xIntent(m.title, pct(price), `/m/${m.id}`)}
              target="_blank"
              rel="noreferrer"
            >
              Share on X
            </a>
          )}
        </p>
      )}
      {m.onchain && (
        <a className="mt-4 block text-xs text-gray-400 underline" href={solscanAccount(m.onchain.pda, "devnet")} target="_blank" rel="noreferrer">
          pm-AMM market {shortKey(m.onchain.pda)}
        </a>
      )}
    </div>
  );
}
