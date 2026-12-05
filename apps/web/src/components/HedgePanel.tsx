"use client";
// Hedge a duel position with Phoenix perps (display only; trades happen on Phoenix).
//
// A position of N shares paying N mUSDC if A outperforms B is worth V = N·Φ(z), z = d / (σ√τ),
// with d = ln(A/A₀) − ln(B/B₀) and τ the hours left. A small move dr in A's log price changes V by
// N·φ(z)/(σ√τ)·dr, the same as a long of H = N·φ(z)/(σ√τ) dollars in A (and a short of H in B).
// Shorting H of A-PERP and longing H of B-PERP flattens that exposure for small moves.
import { useState } from "react";
import type { BoardDetail, DuelDetail, DuelLeg } from "@/lib/api";
import { TokenIcon } from "./ui";

const phi = (z: number) => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
const usd = (x: number) => `$${x.toLocaleString(undefined, { maximumFractionDigits: x < 100 ? 2 : 0 })}`;

export function HedgePanel({ m, d, side }: { m: BoardDetail; d: DuelDetail; side: "yes" | "no" }) {
  const [shares, setShares] = useState(100);
  const [a, b] = d.legs;
  const start = Date.parse(m.window.start);
  const end = Date.parse(m.window.end);
  const now = Math.max(Date.now(), start);
  const tauH = Math.max(0, (end - now) / 3_600_000);
  const spread = a.ret != null && b.ret != null ? a.ret - b.ret : 0;
  const sigmaT = d.sigmaPerSqrtH * Math.sqrt(tauH);
  // Near expiry the hedge ratio swings wildly with every tick: stop suggesting one in the last 10%.
  const unstable = tauH <= (0.1 * (end - start)) / 3_600_000 || sigmaT <= 0;
  const h = unstable ? 0 : (shares * phi(spread / sigmaT)) / sigmaT;

  // Holding A ("yes") is long A / short B, so the hedge is short A-PERP, long B-PERP; the other way for B.
  const [shortLeg, longLeg] = side === "yes" ? [a, b] : [b, a];
  const winner = side === "yes" ? a.symbol : b.symbol;
  // Funding is paid by longs when positive: the short leg receives it, the long leg pays it.
  const fundingPerHour =
    shortLeg.perp?.fundingPct1h != null && longLeg.perp?.fundingPct1h != null ? (h * (shortLeg.perp.fundingPct1h - longLeg.perp.fundingPct1h)) / 100 : null;
  const hedgeable = !!(a.perp && b.perp);

  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
        Your position:
        <input
          type="number"
          min={1}
          value={shares}
          onChange={(e) => setShares(Math.max(1, Number(e.target.value) || 1))}
          className="w-24 rounded-lg border border-line px-2 py-1 text-right font-semibold text-ink outline-none focus:border-gray-400"
        />
        shares of <b className="text-ink">{winner}</b> outperforming
      </div>

      {!hedgeable ? (
        <p className="mt-3 text-sm text-gray-400">One of the legs has no Phoenix perp, so this duel can't be hedged there.</p>
      ) : unstable ? (
        <p className="mt-3 rounded-lg bg-gray-50 p-3 text-sm text-gray-500">
          Last 10% of the window: the hedge ratio swings with every tick, so we stop suggesting one. Hold to resolution or close the perps.
        </p>
      ) : (
        <>
          <p className="mt-3 text-sm text-gray-500">
            Each 1% move in the spread changes your position by about <b className="text-ink">{usd(h / 100)}</b>, so right now it behaves like long{" "}
            <b className="text-ink">{usd(h)}</b> of {shortLeg.symbol} and short <b className="text-ink">{usd(h)}</b> of {longLeg.symbol}. To lock in today&apos;s
            price for small moves:
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <HedgeLeg leg={shortLeg} dir="short" notional={h} />
            <HedgeLeg leg={longLeg} dir="long" notional={h} />
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-400">
            <span>σ {(d.sigmaPerSqrtH * 100).toFixed(1)}%/√h · {tauH.toFixed(1)}h left · z {(spread / sigmaT).toFixed(2)}</span>
            {fundingPerHour != null && (
              <span>
                Funding now: you {fundingPerHour >= 0 ? "receive" : "pay"} ≈ {usd(Math.abs(fundingPerHour))}/h
              </span>
            )}
            <span>Rebalance as the spread moves: the ratio is exact only for small moves.</span>
          </div>
        </>
      )}
    </div>
  );
}

function HedgeLeg({ leg, dir, notional }: { leg: DuelLeg; dir: "long" | "short"; notional: number }) {
  const p = leg.perp!;
  const qty = p.mark ? notional / p.mark : null;
  return (
    <a href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl bg-gray-50 px-3 py-2.5 hover:bg-gray-100">
      <TokenIcon src={leg.image} label={leg.symbol} size={28} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-ink">
          <span className={dir === "short" ? "text-no" : "text-yes"}>{dir === "short" ? "Short" : "Long"}</span> {p.symbol}-PERP {usd(notional)}
        </div>
        <div className="text-xs text-gray-400">
          {qty != null ? `${qty.toLocaleString(undefined, { maximumFractionDigits: 0 })} ${p.symbol} @ mark $${p.mark!.toPrecision(4)}` : "mark –"}
          {p.fundingPct1h != null && ` · funding ${p.fundingPct1h >= 0 ? "+" : ""}${p.fundingPct1h.toFixed(4)}%/h`}
        </div>
      </div>
      <span className="text-xs font-semibold text-gray-500">Phoenix →</span>
    </a>
  );
}
