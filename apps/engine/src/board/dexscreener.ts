// DexScreener public API (no key): token names, logos and spot prices for DISPLAY only.
// Never used for resolution: it is a centralised, unsigned source that nobody can re-check later.
// Resolution stays on Solana RPC (M1/M2) and signed Pyth updates (M3).
//
// Endpoint: GET https://api.dexscreener.com/tokens/v1/solana/{mint,mint,...} (≤ 30 mints per call).
const BASE = "https://api.dexscreener.com/tokens/v1/solana";
const MAX_PER_CALL = 30;

export type DexToken = {
  mint: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  priceUsd: number | null;
  liquidityUsd: number | null;
  marketCap: number | null;
  change: { m5?: number; h1?: number; h6?: number; h24?: number };
  volume24h: number | null;
  pairUrl: string;
};

type Pair = {
  url: string;
  baseToken: { address: string; name: string; symbol: string };
  priceUsd?: string;
  liquidity?: { usd?: number };
  marketCap?: number;
  fdv?: number;
  volume?: { h24?: number };
  priceChange?: DexToken["change"];
  info?: { imageUrl?: string };
};

/** Best (most liquid) pair per mint. Mints without any pair are simply missing from the result. */
export async function fetchTokens(mints: string[]): Promise<Map<string, DexToken>> {
  const out = new Map<string, DexToken>();
  for (let i = 0; i < mints.length; i += MAX_PER_CALL) {
    const chunk = mints.slice(i, i + MAX_PER_CALL);
    const res = await fetch(`${BASE}/${chunk.join(",")}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`dexscreener HTTP ${res.status}`);
    const pairs = (await res.json()) as Pair[];
    for (const p of pairs) {
      const mint = p.baseToken.address;
      const liq = p.liquidity?.usd ?? 0;
      const prev = out.get(mint);
      if (prev && (prev.liquidityUsd ?? 0) >= liq) continue;
      out.set(mint, {
        mint,
        symbol: p.baseToken.symbol.trim(),
        name: p.baseToken.name.trim(),
        imageUrl: p.info?.imageUrl ?? prev?.imageUrl ?? null,
        priceUsd: p.priceUsd ? Number(p.priceUsd) : null,
        liquidityUsd: liq || null,
        marketCap: p.marketCap ?? p.fdv ?? null,
        change: p.priceChange ?? {},
        volume24h: p.volume?.h24 ?? null,
        pairUrl: p.url,
      });
    }
  }
  return out;
}
