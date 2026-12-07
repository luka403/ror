"use client";
// Public traction: markets, traders, trades, volume and fees. House wallets are excluded by the engine.
import Link from "next/link";
import { useEffect, useState } from "react";
import { shortKey, solscanAccount, solscanTx, type Stats } from "@/lib/api";
import { usePoll } from "@/lib/usePoll";
import { STATS_STUB } from "@/lib/statsStub";

const musdc = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : 2 });

function utcStamp(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return (
    d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"
  );
}

function dayLabel(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  if (!y || !m || !d) return day;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function StatsPage() {
  const live = usePoll<Stats>("/api/stats", 30_000);
  const [sample, setSample] = useState(false);
  useEffect(() => {
    setSample(new URLSearchParams(window.location.search).has("sample"));
  }, []);

  // Offline shows an error, never sample numbers: a judge must not read fake traction as real.
  const offline = !live.data && !!live.error;
  const showingSample = sample;
  const stats = showingSample ? STATS_STUB : live.data;
  const noTrades = !!stats && stats.trades === 0 && stats.recentTrades.length === 0;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-5 py-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Stats</h1>
        <p className="mt-1 text-sm text-gray-500">
          Devnet traction on pm-AMM. House wallets are excluded.
          {stats && <span className="text-gray-400"> · updated {utcStamp(stats.asOf)}</span>}
        </p>
      </div>

      {showingSample && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">
          Sample data, not live traction. Open /stats without ?sample=1 for the engine&apos;s numbers.
        </p>
      )}

      {offline && !showingSample ? (
        <p className="rounded-xl bg-no-soft p-4 text-sm text-no">
          Engine API unreachable ({live.error}). Live numbers will appear when it is back.
        </p>
      ) : !stats ? (
        <StatsSkeleton />
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <Stat label="Created" value={String(stats.markets.created)} />
            <Stat label="Live" value={String(stats.markets.live)} />
            <Stat label="Resolved" value={String(stats.markets.resolved)} />
            <Stat label="Traders" value={String(stats.traders)} />
            <Stat label="Trades" value={String(stats.trades)} />
            <Stat label="Volume" value={musdc(stats.volumeUsdc)} hint="mUSDC" />
            <Stat label="Fees" value={musdc(stats.feesUsdc)} hint="mUSDC" />
          </section>

          {noTrades && !showingSample && (
            <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-600">
              No trades yet. Markets stay in preview until they list on-chain, so traders, volume and fees stay at zero.
            </p>
          )}

          <DailyBars daily={stats.daily} />
          <RecentTrades trades={stats.recentTrades} />
        </>
      )}
    </main>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line px-4 py-3">
      <div className="text-xs font-medium text-gray-400">{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums text-ink">{value}</div>
      {hint && <div className="text-[11px] text-gray-400">{hint}</div>}
    </div>
  );
}

function DailyBars({ daily }: { daily: Stats["daily"] }) {
  const max = Math.max(1, ...daily.map((d) => d.volumeUsdc));
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-ink">Daily volume</h2>
      {daily.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-8 text-sm text-gray-500">No daily volume yet.</div>
      ) : (
        <div className="rounded-2xl border border-line p-4">
          <div className="flex h-28 items-end gap-2">
            {daily.map((d) => (
              <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${d.day}: ${musdc(d.volumeUsdc)} mUSDC · ${d.trades} trades · ${d.traders} traders`}>
                <div
                  className={`w-full rounded-t-sm ${d.volumeUsdc > 0 ? "bg-emerald-400" : "bg-gray-100"}`}
                  style={{ height: `${Math.max(d.volumeUsdc > 0 ? 8 : 2, (d.volumeUsdc / max) * 96)}px` }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between gap-2 text-[11px] text-gray-400">
            {daily.map((d) => (
              <span key={d.day} className="min-w-0 flex-1 truncate text-center">
                {dayLabel(d.day)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function RecentTrades({ trades }: { trades: Stats["recentTrades"] }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-ink">Recent trades</h2>
      {trades.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-8 text-sm text-gray-500">
          No trades yet. When someone trades, the devnet transaction shows up here.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-line text-xs text-gray-400">
              <tr>
                <th className="px-4 py-2 font-medium">Time</th>
                <th className="px-4 py-2 font-medium">Wallet</th>
                <th className="px-4 py-2 font-medium">Market</th>
                <th className="px-4 py-2 font-medium">Side</th>
                <th className="px-4 py-2 text-right font-medium">mUSDC</th>
                <th className="px-4 py-2 font-medium">Tx</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((trade) => (
                <tr key={trade.signature} className="border-b border-line last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 text-gray-500">{utcStamp(trade.t)}</td>
                  <td className="px-4 py-3">
                    <a href={solscanAccount(trade.wallet, "devnet")} target="_blank" rel="noreferrer" className="font-mono text-xs text-ink hover:underline">
                      {shortKey(trade.wallet)}
                    </a>
                  </td>
                  <td className="max-w-[280px] px-4 py-3">
                    <Link href={`/m/${trade.marketId}`} className="line-clamp-2 font-medium text-ink hover:underline">
                      {trade.title || shortKey(trade.marketId)}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${trade.side === "yes" ? "bg-yes-soft text-yes" : "bg-no-soft text-no"}`}>
                      {trade.side === "yes" ? "Yes" : "No"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold text-ink">{musdc(trade.usdc)}</td>
                  <td className="px-4 py-3">
                    <a href={solscanTx(trade.signature, "devnet")} target="_blank" rel="noreferrer" className="text-xs font-medium text-yes hover:underline">
                      Solscan
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function StatsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-gray-100" />
        ))}
      </div>
      <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />
      <div className="h-48 animate-pulse rounded-2xl bg-gray-100" />
    </div>
  );
}
