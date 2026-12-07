"use client";
import Link from "next/link";
import { useState } from "react";
import { usePoll } from "@/lib/usePoll";
import { pct, solscanTx, shortKey, usdCompact, type BoardDetail, type BoardMarket, type HourlyPoint, type Pulse } from "@/lib/api";
import { Countdown } from "./Countdown";
import { MarketCard } from "./MarketCard";
import { ListingChip, MarketGlyph, ProbChart, StatusChip, TokenIcon, YesNo } from "./ui";

const CATEGORIES = ["All", "Graduations", "Duels"] as const;

export function Board() {
  const board = usePoll<BoardMarket[]>("/api/board", 10_000);
  const pulse = usePoll<Pulse>("/api/pulse", 10_000);
  const [cat, setCat] = useState<(typeof CATEGORIES)[number]>("All");
  const markets = board.data ?? [];
  const featured = markets.find((m) => m.family === "pulse" && m.status === "live") ?? markets[0];
  const shown = markets.filter((m) => cat === "All" || m.category === cat);

  return (
    <main>
      <Ticker recent={(pulse.data?.recent ?? []).filter((g) => g.quote === "SOL" || g.quote === "USDC")} />
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-8">
        {board.error && !board.data && (
          <p className="rounded-xl bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
            The engine is offline, so the board is empty. Markets show up again when the API is back.
          </p>
        )}
        {!board.data && !board.error && <div className="h-[340px] animate-pulse rounded-3xl bg-gray-100" />}
        {featured && <Featured id={featured.id} />}

        <section>
          <div className="mb-4 flex items-center gap-2">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => setCat(c)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${cat === c ? "bg-ink text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
              >
                {c}
              </button>
            ))}
            <span className="ml-auto text-xs text-gray-400">{markets.length} markets · auto-generated</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((m) => (
              <MarketCard key={m.id} m={m} />
            ))}
            {board.data && shown.length === 0 && <div className="text-sm text-gray-500">Nothing here yet.</div>}
            {!board.data && !board.error && [0, 1, 2].map((i) => <div key={i} className="h-48 animate-pulse rounded-2xl bg-gray-100" />)}
          </div>
        </section>

        <HowItWorks />
        <ActivityChart />
      </div>
    </main>
  );
}

function Featured({ id }: { id: string }) {
  const { data: m } = usePoll<BoardDetail>(`/api/board/${id}`, 10_000);
  if (!m) return <div className="h-[340px] animate-pulse rounded-3xl bg-gray-100" />;
  const primary = m.outcomes.find((o) => o.primary) ?? m.outcomes[0]!;
  const delta = primary.open != null ? primary.yes - primary.open : 0;
  const rows = [...m.outcomes].sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
  const chart = m.detail.chart;
  return (
    <section className="grid gap-6 rounded-3xl border border-line bg-white p-6 shadow-[0_2px_20px_rgba(0,0,0,0.04)] md:grid-cols-[1.4fr_1fr]">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <StatusChip m={m} />
          <ListingChip m={m} />
        </div>
        <Link href={`/m/${m.id}`} className="mt-3 flex items-start gap-3 hover:underline">
          <MarketGlyph m={m} size={48} />
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-ink">{m.title}</h1>
        </Link>
        <div className="mt-4 flex items-baseline gap-3">
          <span className="text-4xl font-bold tabular-nums text-yes">{pct(primary.yes)}</span>
          <span className="text-sm text-gray-500">
            chance of {primary.label.toLowerCase()}
            {primary.source === "pool" && primary.model != null && <span className="ml-1 text-gray-400">· model {pct(primary.model)}</span>}
          </span>
          {Math.abs(delta) >= 0.005 && (
            <span className={`text-sm font-semibold ${delta > 0 ? "text-yes" : "text-no"}`}>
              {delta > 0 ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))} since open
            </span>
          )}
        </div>
        <div className="mt-2">
          <ProbChart points={chart} reference={m.detail.kind === "pulse" && m.listing === "onchain" ? m.detail.modelChart : undefined} start={m.window.start} end={m.window.end} height={200} />
        </div>
      </div>
      <div className="flex flex-col">
        {m.detail.kind === "pulse" && (
          <div className="mb-4 rounded-2xl bg-gray-50 p-4">
            <div className="text-xs font-medium uppercase tracking-wider text-gray-500">Graduations so far</div>
            <div className="mt-1 flex items-end gap-3">
              <span className="text-5xl font-bold tabular-nums text-ink">{m.detail.count}</span>
              <span className="pb-1.5 text-sm text-gray-500">
                expected {m.detail.model.mu.toFixed(1)} · closes in <Countdown to={m.tradingEnd} />
              </span>
            </div>
          </div>
        )}
        <div className="divide-y divide-line">
          {rows.map((o) => (
            <Link key={o.key} href={`/m/${m.id}`} className="flex items-center gap-3 py-3">
              <span className={`flex-1 whitespace-nowrap text-sm ${o.primary ? "font-semibold text-ink" : "text-gray-600"}`}>{o.label}</span>
              <span className="w-12 text-right font-bold tabular-nums">{pct(o.yes)}</span>
              <span className="w-36 sm:w-44">
                <YesNo p={o.yes} />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-auto pt-4 text-xs leading-relaxed text-gray-400">{m.subtitle}. Resolved from public Solana RPC; anyone can re-run the count.</p>
      </div>
    </section>
  );
}

function Ticker({ recent }: { recent: Pulse["recent"] }) {
  if (!recent.length) return <div className="h-10 border-b border-line" />;
  const items = [...recent, ...recent];
  return (
    <div className="overflow-hidden border-b border-line bg-gray-50/60">
      <div className="flex w-max animate-marquee gap-8 py-2.5 text-sm">
        {items.map((g, i) => (
          <a key={`${g.mint}-${i}`} href={solscanTx(g.signature)} target="_blank" rel="noreferrer" className="flex items-center gap-2 whitespace-nowrap text-gray-600 hover:text-ink">
            <TokenIcon src={g.image_url} label={g.symbol ?? g.mint} size={18} />
            <span className="font-semibold text-ink">{g.symbol ? `$${g.symbol}` : shortKey(g.mint)}</span>
            <span className="text-gray-400">graduated {g.block_time.slice(11, 16)}</span>
            {g.market_cap ? <span className="text-gray-400">· {usdCompact(g.market_cap)}</span> : null}
            {g.is_mayhem ? <span className="rounded bg-orange-50 px-1.5 text-[11px] font-semibold text-orange-600">mayhem</span> : null}
          </a>
        ))}
      </div>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { n: "1", t: "Auto-generated", d: "Every hour the generator turns live trench activity into a market. Nobody types the question." },
    { n: "2", t: "Model-priced", d: "The line and opening price come from a 7-day baseline and a live regime factor. Pool size is capped by the cost to rig it." },
    { n: "3", t: "Math-resolved", d: "Outcomes come from on-chain data with published evidence. Run one command and get the same answer." },
  ];
  return (
    <section id="how" className="grid scroll-mt-20 gap-4 rounded-3xl bg-gray-50 p-6 md:grid-cols-3">
      {steps.map((s) => (
        <div key={s.n}>
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">{s.n}</div>
          <div className="mt-3 font-semibold text-ink">{s.t}</div>
          <p className="mt-1 text-sm leading-relaxed text-gray-500">{s.d}</p>
        </div>
      ))}
      <Link href="/how" className="text-sm font-semibold text-ink underline decoration-gray-300 underline-offset-2 md:col-span-3">
        How a market is priced, listed and checked
      </Link>
    </section>
  );
}

function ActivityChart() {
  const { data } = usePoll<HourlyPoint[]>("/api/hourly?hours=48", 60_000);
  if (!data) return null;
  const max = Math.max(1, ...data.map((p) => p.count));
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-ink">Graduations per hour, last 48h</h2>
      <div className="rounded-2xl border border-line p-4">
        <div className="flex h-28 items-end gap-[3px]">
          {data.map((p, i) => (
            <div
              key={p.hour}
              title={`${p.hour.slice(5, 16).replace("T", " ")} UTC: ${p.count}`}
              className={`flex-1 rounded-t-sm ${i === data.length - 1 ? "bg-emerald-500" : "bg-emerald-200 hover:bg-emerald-400"}`}
              style={{ height: `${Math.max(2, (p.count / max) * 100)}%` }}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-[11px] text-gray-400">
          <span>48h ago</span>
          <span>UTC hours · SOL/USDC-quoted graduations</span>
          <span>now</span>
        </div>
      </div>
    </section>
  );
}
