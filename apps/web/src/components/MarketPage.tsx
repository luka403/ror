"use client";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useState } from "react";
import { usePoll } from "@/lib/usePoll";
import {
  pct,
  shortKey,
  solscanTx,
  usdCompact,
  type BoardDetail,
  type DuelDetail,
  type MarketDetail,
  type PulseDetail,
} from "@/lib/api";
import { Countdown } from "./Countdown";
import { OrderTicket } from "./OrderTicket";
import { TrackRecordTable } from "./TrackRecord";
import { HedgePanel } from "./HedgePanel";
import { ListingChip, MarketGlyph, ProbChart, StatusChip, TokenIcon, YesNo } from "./ui";
import { xIntent } from "@/lib/share";

const hhmm = (iso: string) => iso.slice(11, 16);

export function MarketPage({ id }: { id: string }) {
  const { data: m, error } = usePoll<BoardDetail>(`/api/board/${id}`, 8_000);
  const [selected, setSelected] = useState<string | null>(null);
  const [side, setSide] = useState<"yes" | "no">("yes");

  if (error && !m) {
    if (error.includes("HTTP 404")) notFound();
    return (
      <main className="mx-auto max-w-6xl px-5 py-10">
        <p className="rounded-xl bg-amber-50 p-4 text-sm leading-relaxed text-amber-800">
          The engine is offline, so this market can't load. Leave the tab open; it fills in when the API is back.
        </p>
      </main>
    );
  }
  if (!m) return <MarketSkeleton />;

  const rows = m.family === "pulse" ? [...m.outcomes].sort((a, b) => (a.line ?? 0) - (b.line ?? 0)) : m.outcomes;
  const primary = m.outcomes.find((o) => o.primary) ?? m.outcomes[0]!;
  const outcome = m.outcomes.find((o) => o.key === selected) ?? primary;
  const delta = primary.open != null ? primary.yes - primary.open : 0;

  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-8">
        <div>
          <div className="text-sm text-gray-400">
            <Link href="/" className="hover:text-ink">Markets</Link> / {m.category}
          </div>
          <div className="mt-3 flex items-start gap-4">
            <MarketGlyph m={m} size={56} />
            <div>
              <h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink">{m.title}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-gray-500">
                <StatusChip m={m} />
                <ListingChip m={m} />
                <span>
                  {m.status === "live" ? (
                    <>Closes in <Countdown to={m.tradingEnd} /></>
                  ) : (
                    <>Window {hhmm(m.window.start)}–{hhmm(m.window.end)} UTC</>
                  )}
                </span>
                {m.seedUsdc ? <span>Pool {m.seedUsdc} mUSDC</span> : null}
                <a
                  href={xIntent(m.title, pct(primary.yes), `/m/${m.id}`)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-ink underline decoration-gray-300 underline-offset-2 hover:decoration-ink"
                >
                  Share on X
                </a>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-baseline gap-3">
            <span className="text-5xl font-bold tabular-nums text-yes">{pct(primary.yes)}</span>
            <span className="text-gray-500">
              chance{m.family === "pulse" ? ` of ${primary.label.toLowerCase()}` : ` ${primary.label} wins`}
              {primary.source === "pool" && primary.model != null && <span className="ml-2 text-gray-400">· model {pct(primary.model)}</span>}
            </span>
            {Math.abs(delta) >= 0.005 && (
              <span className={`text-sm font-semibold ${delta > 0 ? "text-yes" : "text-no"}`}>
                {delta > 0 ? "▲" : "▼"} {Math.abs(Math.round(delta * 100))} since open
              </span>
            )}
          </div>
          <div className="mt-3 rounded-2xl border border-line p-3">
            <ProbChart
              points={m.detail.chart}
              reference={m.detail.kind === "pulse" && m.listing === "onchain" ? m.detail.modelChart : undefined}
              start={m.window.start}
              end={m.window.end}
              height={260}
            />
            {m.listing === "onchain" && m.detail.kind === "pulse" && (
              <div className="mt-1 flex gap-4 px-2 text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-yes" /> Pool price (pm-AMM)</span>
                <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-gray-400" /> Model probability</span>
              </div>
            )}
          </div>
        </div>

        <section>
          <div className="mb-2 hidden text-xs font-medium uppercase tracking-wider text-gray-400 sm:flex">
            <span className="flex-1">Outcome</span>
            <span className="w-20 text-right">Chance</span>
            <span className="w-56" />
          </div>
          <div className="divide-y divide-line rounded-2xl border border-line">
            {rows.map((o) => (
              <div key={o.key} className={`flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center ${o.key === outcome.key ? "bg-gray-50" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className={`font-semibold ${o.primary ? "text-ink" : "text-gray-700"}`}>{o.label}</div>
                  <div className="text-xs text-gray-400">
                    {m.family === "duel"
                      ? "Outperforms the other leg"
                      : o.source === "pool"
                        ? `Pool price · model ${pct(o.model ?? o.yes)}`
                        : o.primary
                          ? m.listing === "onchain" ? "Listed line · trades on-chain" : "Listed line · model price"
                          : "Ladder rung · model price"}
                    {o.open != null ? ` · opened ${pct(o.open)}` : ""}
                  </div>
                </div>
                <div className="text-xl font-bold tabular-nums sm:w-20 sm:text-right">{pct(o.yes)}</div>
                <div className="flex w-full gap-2 sm:w-56">
                  {(["yes", "no"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        setSelected(o.key);
                        setSide(s);
                      }}
                      className={`flex-1 rounded-lg py-2 text-sm font-semibold ${s === "yes" ? "bg-yes-soft text-yes hover:bg-yes hover:text-white" : "bg-no-soft text-no hover:bg-no hover:text-white"}`}
                    >
                      {m.family === "duel" ? (s === "yes" ? "Buy" : "Sell") : s === "yes" ? "Yes" : "No"} {Math.min(99, Math.max(1, Math.round((s === "yes" ? o.yes : 1 - o.yes) * 100)))}¢
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {m.detail.kind === "pulse" ? <PulseSections m={m} d={m.detail} /> : <DuelSections m={m} d={m.detail} side={side} />}
      </div>

      <aside className="lg:sticky lg:top-6 lg:self-start">
        <OrderTicket m={m} outcome={outcome} side={side} onSide={setSide} />
      </aside>
    </main>
  );
}

function MarketSkeleton() {
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <div className="h-4 w-32 animate-pulse rounded bg-gray-100" />
        <div className="h-16 animate-pulse rounded-2xl bg-gray-100" />
        <div className="h-72 animate-pulse rounded-2xl bg-gray-100" />
        <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-gray-100" />
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-lg font-bold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Stat({ k, v, hint }: { k: string; v: string; hint?: string }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3">
      <div className="text-xs text-gray-500">{k}</div>
      <div className="mt-0.5 text-lg font-bold tabular-nums text-ink">{v}</div>
      {hint && <div className="text-[11px] text-gray-400">{hint}</div>}
    </div>
  );
}

function PulseSections({ m, d }: { m: BoardDetail; d: PulseDetail }) {
  const ev = usePoll<MarketDetail>(m.onchain ? `/api/markets/${m.onchain.specHash}` : null, 30_000).data;
  const md = d.model;
  return (
    <>
      <Section title="Why this line">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat k="7-day baseline" v={md.eWin.toFixed(1)} hint="same UTC hours, trimmed mean" />
          <Stat k="Regime factor" v={`×${md.mHat.toFixed(2)}`} hint="last 48h vs baseline" />
          <Stat k="Expected" v={md.mu.toFixed(1)} hint={`± ${md.sd.toFixed(1)} (1 sd)`} />
          <Stat k="Opened at" v={pct(md.p0)} hint={`line ${md.line}`} />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-gray-500">
          Expected {md.eWin.toFixed(1)} × regime {md.mHat.toFixed(2)} = {md.mu.toFixed(1)} graduations. The count is modelled as a negative binomial, the line is
          its median + 0.5, so the market opens near 50%. Live chances condition on the {d.count} graduations so far and the time left. Forcing one extra
          graduation costs about ${d.costToRigUsd}, which is why the pool is {m.seedUsdc} mUSDC and no more.
        </p>
      </Section>

      {d.track && d.track.rows.length > 0 && (
        <Section title="Track record">
          <TrackRecordTable t={d.track} />
        </Section>
      )}

      <Section title="Rules">
        <div className="space-y-2 rounded-2xl border border-line p-4 text-sm leading-relaxed text-gray-600">
          <p>
            Counts distinct mints whose pump.fun bonding curve migrated to PumpSwap (a <code className="rounded bg-gray-100 px-1">CompletePumpAmmMigrationEvent</code>{" "}
            in a successful transaction) with block time in [{hhmm(m.window.start)}, {hhmm(m.window.end)}) UTC on {m.window.start.slice(0, 10)}. Universe:{" "}
            {d.universe.replaceAll("_", " ")}. YES if the count is greater than the line; a tie is impossible (lines end in .5). If data is unavailable 2h after
            close the market resolves NO.
          </p>
          <p className="text-gray-400">
            Every migration touches pump&apos;s withdraw authority, so its signature history is the complete list. The spec hash is written on-chain in the creation
            transaction, before trading starts.
          </p>
          {m.onchain && <p className="font-mono text-xs text-gray-400">spec {m.onchain.specHash}</p>}
        </div>
      </Section>

      {ev?.evidence?.counted && (
        <Section title="Evidence">
          <div className="rounded-2xl border border-line p-4 text-sm text-gray-600">
            {ev.evidence.signaturesScanned} withdraw-authority transactions scanned → <b>{ev.evidence.count}</b> counted → <b>{ev.evidence.outcome}</b>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-gray-900 p-3 text-xs text-gray-100">pnpm verify -- --market {ev.market_pda}</pre>
            {ev.resolve_sig && (
              <a className="mt-2 inline-block text-xs underline" href={solscanTx(ev.resolve_sig, "devnet")} target="_blank" rel="noreferrer">
                resolve transaction
              </a>
            )}
          </div>
        </Section>
      )}

      <Section title={`Graduations in this window (${d.count})`}>
        {d.graduations.length === 0 ? (
          <p className="text-sm text-gray-400">{m.status === "upcoming" ? "The window hasn't started." : "None yet."}</p>
        ) : (
          <div className="max-h-96 divide-y divide-line overflow-y-auto rounded-2xl border border-line">
            {d.graduations.map((g, i) => (
              <a key={g.mint} href={solscanTx(g.signature)} target="_blank" rel="noreferrer" className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-gray-50">
                <span className="w-6 text-xs text-gray-400">{d.graduations.length - i}</span>
                <TokenIcon src={g.image} label={g.symbol ?? g.mint} size={24} />
                <span className="w-32 truncate font-semibold">{g.symbol ? `$${g.symbol}` : shortKey(g.mint)}</span>
                <span className="font-mono text-xs text-gray-400">{shortKey(g.mint)}</span>
                {g.mayhem && <span className="rounded bg-orange-50 px-1.5 text-[11px] font-semibold text-orange-600">mayhem</span>}
                <span className="ml-auto text-xs text-gray-400">{g.t.slice(11, 19)} UTC</span>
              </a>
            ))}
          </div>
        )}
      </Section>
    </>
  );
}

function DuelSections({ m, d, side }: { m: BoardDetail; d: DuelDetail; side: "yes" | "no" }) {
  return (
    <>
      <Section title="The legs">
        <div className="grid gap-3 sm:grid-cols-2">
          {d.legs.map((l) => (
            <div key={l.mint} className="rounded-2xl border border-line p-4">
              <div className="flex items-center gap-3">
                <TokenIcon src={l.image} label={l.symbol} size={36} />
                <div>
                  <div className="font-bold">{l.symbol}</div>
                  <div className="text-xs text-gray-400">MC {usdCompact(l.marketCap)}</div>
                </div>
                <div className="ml-auto text-right">
                  <div className="font-semibold tabular-nums">{l.price != null ? `$${l.price.toPrecision(4)}` : "–"}</div>
                  {l.ret != null && (
                    <div className={`text-sm font-semibold ${l.ret >= 0 ? "text-yes" : "text-no"}`}>
                      {l.ret >= 0 ? "+" : ""}
                      {(l.ret * 100).toFixed(2)}% since open
                    </div>
                  )}
                </div>
              </div>
              {l.perp && (
                <div className="mt-3 flex justify-between rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
                  <span>{l.perp.symbol}-PERP on Phoenix</span>
                  <span className="tabular-nums">
                    mark {l.perp.mark != null ? `$${l.perp.mark.toPrecision(4)}` : "–"}
                    {l.perp.fundingPct1h != null && ` · ${l.perp.fundingPct1h >= 0 ? "+" : ""}${l.perp.fundingPct1h.toFixed(4)}%/h`}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      </Section>
      <Section title="Hedge on Phoenix">
        <HedgePanel m={m} d={d} side={side} />
      </Section>
      <Section title="Rules">
        <div className="space-y-2 rounded-2xl border border-line p-4 text-sm leading-relaxed text-gray-600">
          <p>
            {d.legs[0].symbol} wins if ln(TWAP<sub>end</sub>/TWAP<sub>ref</sub>) of {d.legs[0].symbol} is greater than that of {d.legs[1].symbol}. Reference = mean
            price over {d.refWindow}; end = mean over the last 20 minutes before {hhmm(m.window.end)} UTC. Exact tie → {d.legs[1].symbol}.{" "}
            {d.priceSource === "phoenix"
              ? "Prices are the final 1-minute Phoenix perp mark-price candles (median of oracle, book and outside venues). They are public history, so anyone can re-fetch them and get the same result."
              : d.priceSource === "pyth"
                ? "Prices are signed Pyth updates, published as evidence."
                : "Prices come from DexScreener and are for display only."}
          </p>
          <p className="text-gray-400">
            Opens at 50% by construction: no momentum tilt. Live chance = Φ(spread / σ√time-left) with σ = {(d.sigmaPerSqrtH * 100).toFixed(1)}% per √hour
            {d.priceSource === "phoenix" ? " from the last 24h of 5-minute Phoenix marks." : "."}
          </p>
        </div>
      </Section>
      <YesNoNote />
    </>
  );
}

function YesNoNote() {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-gray-50 p-4 text-sm text-gray-500">
      <span className="w-40 shrink-0">
        <YesNo p={0.5} />
      </span>
      Each winning share pays 1 mUSDC. Prices are the market&apos;s probability.
    </div>
  );
}
