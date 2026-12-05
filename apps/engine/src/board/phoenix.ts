// Phoenix perps: public mark price and hourly funding for the duel hedge panel (display only,
// no key). Docs: perp-api.phoenix.trade. Cached briefly so the board never waits on Phoenix.
export type PhoenixPerp = {
  symbol: string;          // Phoenix market symbol, e.g. FARTCOIN, kBONK
  mark: number | null;     // mark price in USD (kBONK = 1,000 BONK)
  fundingPct1h: number | null; // latest hourly funding rate, percent; > 0 means longs pay shorts
  fundingAt: string | null;
  url: string;
};

const API = "https://perp-api.phoenix.trade/v1";
const cache = new Map<string, { at: number; v: Promise<PhoenixPerp> }>();

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(5_000) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null; // Phoenix down: the panel shows "–", the market is unaffected
  }
}

async function load(symbol: string): Promise<PhoenixPerp> {
  const [mark, funding] = await Promise.all([
    getJson<{ markPrice?: { price?: number } }>(`/market/${encodeURIComponent(symbol)}/mark-price`),
    getJson<{ rates?: { timestamp: number; fundingRatePercentage: string }[] }>(`/funding/${encodeURIComponent(symbol)}/rates`),
  ]);
  const last = funding?.rates?.reduce((a, b) => (b.timestamp > a.timestamp ? b : a), funding.rates[0]!);
  return {
    symbol,
    mark: mark?.markPrice?.price ?? null,
    fundingPct1h: last ? Number(last.fundingRatePercentage) : null,
    fundingAt: last ? new Date(last.timestamp * 1000).toISOString() : null,
    url: `https://phoenix.trade/${encodeURIComponent(symbol)}`,
  };
}

export function phoenixPerp(symbol: string): Promise<PhoenixPerp> {
  const hit = cache.get(symbol);
  if (hit && Date.now() - hit.at < 15_000) return hit.v;
  const v = load(symbol);
  cache.set(symbol, { at: Date.now(), v });
  return v;
}
