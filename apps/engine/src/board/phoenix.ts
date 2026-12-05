// Phoenix perps through the official Rise SDK (@ellipsis-labs/rise). Public data, no API key.
//
// Two uses:
// 1. Duel prices and resolution: 1-minute **mark-price** candles. Phoenix's mark is a median of its
//    oracle, its own book and outside venues, so one thin venue can't move it; final candles are
//    public history, so anyone can re-fetch them and recompute a duel's outcome.
// 2. The hedge panel: live mark, oracle, hourly funding, volume and open interest.
import { createPhoenixClient } from "@ellipsis-labs/rise";

export type PhoenixPerp = {
  symbol: string;              // Phoenix market symbol, e.g. FARTCOIN, kBONK
  mark: number | null;         // USD per contract unit (kBONK = 1,000 BONK)
  oracle: number | null;
  fundingPct1h: number | null; // current hourly funding rate, percent; > 0 means longs pay shorts
  fundingAt: string | null;    // time of the stats snapshot
  dayVolumeUsd: number | null;
  openInterest: number | null;
  url: string;
};
export type MarkBar = { t: number; mark: number }; // t = bar open time (ms), mark = mark-price close

const client = createPhoenixClient();
const cache = new Map<string, { at: number; v: Promise<unknown> }>();
function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v as Promise<T>;
  const v = fn();
  cache.set(key, { at: Date.now(), v });
  v.catch(() => cache.delete(key));
  return v;
}
const num = (x: unknown) => (x == null ? null : Number.isFinite(Number(x)) ? Number(x) : null);

/** Live stats for the hedge panel. Never throws: if Phoenix is down the panel shows "–". */
export function phoenixPerp(symbol: string): Promise<PhoenixPerp> {
  return cached(`stats:${symbol}`, 15_000, async () => {
    const url = `https://phoenix.trade/${encodeURIComponent(symbol)}`;
    try {
      const s = await client.api.markets().getLatestMarketStats(symbol);
      return {
        symbol,
        mark: num(s.mark_price),
        oracle: num(s.oracle_price),
        fundingPct1h: num(s.current_funding_rate),
        fundingAt: s.timestamp_ms != null ? new Date(Number(s.timestamp_ms)).toISOString() : null,
        dayVolumeUsd: num(s.day_volume_usd),
        openInterest: num(s.open_interest),
        url,
      };
    } catch {
      return { symbol, mark: null, oracle: null, fundingPct1h: null, fundingAt: null, dayVolumeUsd: null, openInterest: null, url };
    }
  });
}

/**
 * Final mark-price bars in [from, to). Bars still open are left out, so the same call made
 * later returns the same numbers (what the resolver and `verify` rely on).
 */
export function markBars(symbol: string, from: number, to: number, timeframe: "1m" | "5m" = "1m"): Promise<MarkBar[]> {
  // Round the cache key to the bar size so polling every few seconds reuses one request.
  const step = timeframe === "1m" ? 60_000 : 300_000;
  const toKey = Math.min(to, Math.floor(Date.now() / step) * step);
  return cached(`bars:${symbol}:${timeframe}:${from}:${toKey}`, 30_000, async () => {
    const out: MarkBar[] = [];
    let cursor = from;
    for (let page = 0; page < 20 && cursor < to; page++) {
      const r = await client.api.candles().getCandlesV2(symbol, { timeframe, from: cursor, to, limit: 10_000, includePartial: false });
      for (const b of r.bars) if (b.isFinal && b.time >= from && b.time < to && Number.isFinite(b.markClose)) out.push({ t: b.time, mark: b.markClose });
      if (!r.page?.hasMore || r.bars.length === 0) break;
      cursor = r.bars.at(-1)!.time + 1;
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  });
}

/** Mean of final 1-minute mark closes in [from, to): the duel's reference and end TWAPs. */
export async function markTwap(symbol: string, from: number, to: number): Promise<{ twap: number; bars: number } | null> {
  const bars = await markBars(symbol, from, to, "1m");
  if (bars.length === 0) return null;
  return { twap: bars.reduce((s, b) => s + b.mark, 0) / bars.length, bars: bars.length };
}
