// Client for the engine's read-only JSON API (apps/engine/src/api.ts).
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export type MarketRow = {
  spec_hash: string;
  market_id: string;
  market_pda: string;
  status: "planned" | "created" | "resolving" | "resolved" | "held" | "failed";
  outcome: "YES" | "NO" | null;
  window_start: string;
  window_end: string;
  trading_end: string;
  resolve_after: string;
  title: string;
  line: string;
  p0: string;
  seed: { usdc: number; costToRigUsd?: number; sTotal?: number };
  create_sig: string | null;
  resolve_sig: string | null;
  evidence_hash: string | null;
  template: string;
};

export type MarketDetail = MarketRow & {
  spec: Record<string, unknown> & { title: string; resolve: { op: string; line: number; tie: string; fallback: string } };
  pricing: Record<string, unknown> | null;
  evidence: {
    count?: number;
    counted?: { slot: number; signature: string; mint: string; quote: string; mayhem: boolean | null }[];
    excluded?: { slot: number; signature: string; mint: string; quote: string; reason: string }[];
    txKinds?: Record<string, number>;
    signaturesScanned?: number;
    outcome?: string;
  } | null;
  note: string | null;
};

export type Pulse = {
  window: { start: string; end: string };
  count: number;
  market: { spec_hash: string; market_pda: string; line: string; title: string } | null;
  recent: { mint: string; block_time: string; signature: string; quote: string; is_mayhem: boolean | null; name: string | null; symbol: string | null; image_url: string | null; market_cap: number | null }[];
};

export type HourlyPoint = { hour: string; count: number };

export async function getJson<T>(path: string): Promise<T> {
  // A free ngrok tunnel answers browsers with an HTML warning page unless this header is set.
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store", headers: { "ngrok-skip-browser-warning": "1" } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

export const solscanTx = (sig: string, cluster?: "devnet") => `https://solscan.io/tx/${sig}${cluster ? `?cluster=${cluster}` : ""}`;
export const solscanAccount = (a: string, cluster?: "devnet") => `https://solscan.io/account/${a}${cluster ? `?cluster=${cluster}` : ""}`;
export const shortKey = (k: string) => `${k.slice(0, 4)}…${k.slice(-4)}`;

// ---- board (apps/engine/src/board/board.ts) ----
/** yes = current price: pm-AMM pool price for a listed line, else the model probability (`model`). */
export type Outcome = { key: string; label: string; line?: number; yes: number; open: number | null; primary?: boolean; model?: number; source?: "pool" | "model" };
export type ChartPoint = { t: string; p: number };
export type BoardMarket = {
  id: string;
  family: "pulse" | "duel";
  category: "Graduations" | "Duels";
  title: string;
  subtitle: string;
  status: "upcoming" | "live" | "closed" | "resolved";
  listing: "onchain" | "preview";
  onchain: { pda: string; specHash: string; outcome: "YES" | "NO" | null } | null;
  window: { start: string; end: string };
  tradingEnd: string;
  outcomes: Outcome[];
  stat: { label: string; value: string };
  icons: string[];
  seedUsdc: number | null;
};
export type PulseDetail = {
  kind: "pulse";
  count: number;
  universe: string;
  model: { eWin: number; mHat: number; mu: number; sd: number; line: number; p0: number; daysUsed: number; quartiles: [number, number, number]; nObs: number; eObs: number; cv: number; warnings: string[]; pricedAt: string };
  costToRigUsd: number;
  chart: ChartPoint[];
  modelChart: ChartPoint[];
  graduations: { mint: string; t: string; signature: string; symbol: string | null; image: string | null; mayhem: boolean | null }[];
  track: TrackRecord | null;
};
export type TrackRow = { start: string; line: number; p0: number; count: number; outcome: "YES" | "NO"; onchain: boolean };
export type TrackRecord = { rows: TrackRow[]; yes: number; meanP0: number; brier: number };
export type PhoenixPerp = {
  symbol: string; mark: number | null; oracle: number | null; fundingPct1h: number | null; fundingAt: string | null;
  dayVolumeUsd: number | null; openInterest: number | null; url: string;
};
export type DuelLeg = {
  symbol: string; mint: string; image: string | null; price: number | null; ref: number | null; ret: number | null; marketCap: number | null;
  phoenix: string | null; perp: PhoenixPerp | null;
};
export type DuelDetail = { kind: "duel"; legs: [DuelLeg, DuelLeg]; sigmaPerSqrtH: number; chart: ChartPoint[]; refWindow: string; priceSource: "phoenix" | "pyth" | "dexscreener" };
export type BoardDetail = BoardMarket & { detail: PulseDetail | DuelDetail };

/** Traction for the pm-AMM bounty. Mirrors GET /api/stats. House wallets are already excluded. */
export type Stats = {
  asOf: string;
  markets: { created: number; live: number; resolved: number };
  traders: number;
  trades: number;
  volumeUsdc: number;
  feesUsdc: number;
  daily: { day: string; trades: number; volumeUsdc: number; traders: number }[];
  recentTrades: { t: string; wallet: string; marketId: string; title: string; side: "yes" | "no"; usdc: number; signature: string }[];
};

export const pct = (p: number) => (p < 0.005 ? "<1%" : p > 0.995 ? ">99%" : `${Math.round(p * 100)}%`);
export const cents = (p: number) => `${Math.min(99, Math.max(1, Math.round(p * 100)))}¢`;
export const usdCompact = (n: number | null | undefined) =>
  n == null ? "–" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}K` : `$${n.toFixed(0)}`;
