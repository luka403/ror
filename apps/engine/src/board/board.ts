// The board: every market the product would list right now, priced by the same models the
// generator uses. A board market is either ON-CHAIN (a pm-AMM market exists: its line is frozen
// in the spec) or a PREVIEW (what the generator will list once it can pay devnet rent). Previews
// are clearly labelled and not tradable; their numbers are the real model output, not mock data.
//
// Families:
//   pulse  M1 Graduation Pulse, 1h and 6h windows, with a strike ladder (quartile rungs).
//          Live windows show P(final count > line | count so far): the rest of the window is
//          NegBin with the model's mean and over-dispersion scaled to the time left.
//   duel   M3 Hedgeable Duel on the allowlist (4h blocks). Live P = Φ(d / σ√τ) from our own
//          recorded spot samples (display only; resolution uses signed Pyth updates).
import { sql } from "../db/client.ts";
import { coverage, UNIVERSES, universeFilter, windowCount, type M1Universe } from "../m1/counts.ts";
import { priceM1, type M1Price } from "../m1/model.ts";
import { NegBin } from "../m1/negbin.ts";
import { COST_PER_GRADUATION_USD } from "../m1/spec.ts";
import { fetchTokens, type DexToken } from "./dexscreener.ts";
import { markBars, markTwap, phoenixPerp, type PhoenixPerp } from "./phoenix.ts";
import { backfillPyth, pythEnabled, recordPyth } from "../pyth/recorder.ts";
import { poolState } from "./pool.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
const CREATE_LEAD = Number(process.env.M1_CREATE_LEAD_MIN ?? 10) * MIN;
const SEED_CAP = Number(process.env.M1_SEED_CAP_USDC ?? 250);
const UNIVERSE_NAME = process.env.M1_UNIVERSE ?? "sol_usdc";
const universe: M1Universe = UNIVERSES[UNIVERSE_NAME]!;

// ---------------------------------------------------------------- types

/** yes = the market's current price: the pm-AMM pool price for a listed line, otherwise the model's
 *  probability. `model` always carries the model's probability so the UI can show both. */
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
  model: Pick<M1Price, "eWin" | "mHat" | "mu" | "sd" | "line" | "p0" | "daysUsed" | "quartiles" | "nObs" | "eObs" | "cv" | "warnings"> & {
    pricedAt: string;
  };
  costToRigUsd: number;
  /** Pool price for on-chain markets, model probability for previews. */
  chart: ChartPoint[];
  /** Model probability over the window (reference line). */
  modelChart: ChartPoint[];
  graduations: { mint: string; t: string; signature: string; symbol: string | null; image: string | null; mayhem: boolean | null }[];
  /** Hourly markets only: how the model's opening line did over the last 24 complete hours. */
  track: TrackRecord | null;
};
export type TrackRow = { start: string; line: number; p0: number; count: number; outcome: "YES" | "NO"; onchain: boolean };
export type TrackRecord = { rows: TrackRow[]; yes: number; meanP0: number; brier: number };
export type DuelLeg = {
  symbol: string; mint: string; image: string | null; price: number | null; ref: number | null; ret: number | null; marketCap: number | null;
  phoenix: string | null; perp: PhoenixPerp | null;
};
export type DuelDetail = { kind: "duel"; legs: [DuelLeg, DuelLeg]; sigmaPerSqrtH: number; chart: ChartPoint[]; refWindow: string; priceSource: "phoenix" | "pyth" | "dexscreener" };
export type BoardDetail = BoardMarket & { detail: PulseDetail | DuelDetail };

// ---------------------------------------------------------------- small helpers

const iso = (t: number) => new Date(t).toISOString();
const idStamp = (t: number) => iso(t).slice(0, 13).replace(/[-T]/g, ""); // 2026120412
const fromStamp = (s: string) => Date.parse(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${s.slice(8, 10)}:00:00Z`);
const hhmm = (t: number) => iso(t).slice(11, 16);

function normCdf(x: number) {
  // Abramowitz–Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

const cache = new Map<string, { at: number; ttl: number; v: Promise<unknown> }>();
function memo<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.v as Promise<T>;
  const v = fn();
  cache.set(key, { at: Date.now(), ttl: ttlMs, v });
  v.catch(() => cache.delete(key));
  return v;
}

// ---------------------------------------------------------------- pulse (M1)

/** Model as the generator would have priced it: at creation time for started windows (frozen). */
function pulseModel(start: number, end: number, now: number) {
  const createdAt = start - CREATE_LEAD;
  if (now >= createdAt) {
    const key = `m1:${start}:${end}`;
    const v = memo(key, 6 * HOUR, () => priceM1({ start: new Date(start), end: new Date(end), now: new Date(createdAt), universe }));
    // Don't freeze a price made while the indexer was behind: re-price every minute until it caught up.
    v.then((r) => {
      const hit = cache.get(key);
      if (hit?.v === v && r.warnings.some((w) => w.startsWith("indexer tip is stale"))) hit.ttl = MIN;
    }, () => {});
    return v;
  }
  return memo(`m1u:${start}:${end}`, MIN, () => priceM1({ start: new Date(start), end: new Date(end), now: new Date(now), universe }));
}

/** P(final > line) given `count` so far and `frac` of the window left. */
export function probOver(model: { mu: number; variance: number }, line: number, count: number, frac: number) {
  const need = Math.floor(line - count); // final > line  ⇔  rest ≥ need + 1  ⇔  rest > need
  if (need < 0) return 1;
  const muR = model.mu * frac;
  if (frac <= 0 || muR < 1e-6) return 0;
  const k = Math.max(1e-6, (model.variance - model.mu) / (model.mu * model.mu));
  return 1 - new NegBin(muR, muR + muR * muR * k).cdf(need);
}

async function onchainFor(start: number, end: number) {
  const [row] = await sql<{ spec_hash: string; market_pda: string; status: string; outcome: "YES" | "NO" | null; line: string; seed: number | null; p0: number | null }[]>`
    select spec_hash, market_pda, status, outcome, spec->'resolve'->>'line' as line, (spec->'seed'->>'usdc')::float as seed,
           (spec->'pricing'->>'p0')::float as p0
    from markets
    where template = 'count_events' and window_start = ${new Date(start)} and window_end = ${new Date(end)}
      and status in ('created', 'resolving', 'resolved')
    order by status = 'resolved' desc limit 1`;
  return row ?? null;
}

async function gradTimes(start: number, end: number) {
  return sql<{ mint: string; block_time: Date; signature: string; is_mayhem: boolean | null; symbol: string | null; image_url: string | null }[]>`
    select g.mint, g.block_time, g.signature, g.is_mayhem, coalesce(m.symbol, c.symbol) as symbol, m.image_url
    from graduations g
    left join token_meta m using (mint)
    left join pp_creates c using (mint)
    where g.block_time >= ${new Date(start)} and g.block_time < ${new Date(end)} and ${universeFilter(universe)}
    order by g.block_time`;
}

async function pulse(hours: 1 | 6, start: number, now: number, withDetail: boolean): Promise<BoardDetail> {
  const end = start + hours * HOUR;
  const [model, chain] = await Promise.all([pulseModel(start, end, now), onchainFor(start, end)]);
  const frozenLine = chain ? Number(chain.line) : model.line;
  const lines = [...new Set([model.quartiles[0] + 0.5, frozenLine, model.quartiles[2] + 0.5])].sort((a, b) => a - b);
  const started = now >= start;
  const count = started ? await windowCount(new Date(start), new Date(Math.min(now, end)), universe) : 0;
  const frac = started ? Math.max(0, (end - Math.min(now, end)) / (end - start)) : 1;
  const status: BoardMarket["status"] = chain?.outcome ? "resolved" : now >= end ? "closed" : started ? "live" : "upcoming";
  // Listed market: its price is the pool price, not the model.
  const pool = chain && !chain.outcome ? await poolState(chain.market_pda) : null;

  const outcomes: Outcome[] = lines.map((line) => {
    const modelP = status === "upcoming" ? probOver(model, line, 0, 1) : probOver(model, line, count, frac);
    const listed = line === frozenLine && !!chain;
    const yes = listed && chain.outcome ? (chain.outcome === "YES" ? 1 : 0) : listed && pool ? pool.yesPrice : modelP;
    return {
      key: `over-${line}`,
      label: `Above ${line}`,
      line,
      yes,
      open: listed && chain.p0 != null ? chain.p0 : probOver(model, line, 0, 1),
      primary: line === frozenLine,
      model: modelP,
      source: listed && (pool || chain.outcome) ? "pool" : "model",
    };
  });
  // Primary outcome (the listed line) first.
  outcomes.sort((a, b) => Number(b.line === frozenLine) - Number(a.line === frozenLine));

  const label = hours === 1 ? `${hhmm(start)}–${hhmm(end)} UTC` : `${hhmm(start)}–${hhmm(end)} UTC (6h)`;
  const market: BoardMarket = {
    id: `pulse-${hours}h-${idStamp(start)}`,
    family: "pulse",
    category: "Graduations",
    title: `How many pump.fun coins graduate ${label}?`,
    subtitle: `Graduations to PumpSwap, ${universe.quoteMints.join("/")} quote${universe.excludeMayhem ? ", mayhem excluded" : ""} · ${iso(start).slice(0, 10)}`,
    status,
    listing: chain ? "onchain" : "preview",
    onchain: chain ? { pda: chain.market_pda, specHash: chain.spec_hash, outcome: chain.outcome } : null,
    window: { start: iso(start), end: iso(end) },
    tradingEnd: iso(end),
    outcomes,
    stat: started ? { label: now >= end ? "Final count" : "So far", value: String(count) } : { label: "Expected", value: model.mu.toFixed(1) },
    icons: [],
    seedUsdc: chain?.seed ?? Math.max(10, Math.round(Math.min(SEED_CAP, 0.2 * COST_PER_GRADUATION_USD * model.sd))),
  };
  if (!withDetail) return market as BoardDetail;

  const grads = started ? await gradTimes(start, Math.min(now, end)) : [];
  const modelChart: ChartPoint[] = [];
  if (started) {
    const step = hours === 1 ? MIN : 5 * MIN;
    let i = 0;
    for (let t = start; t <= Math.min(now, end); t += step) {
      while (i < grads.length && grads[i]!.block_time.getTime() < t) i++;
      modelChart.push({ t: iso(t), p: probOver(model, frozenLine, i, (end - t) / (end - start)) });
    }
    modelChart.push({ t: iso(Math.min(now, end)), p: outcomes[0]!.model ?? outcomes[0]!.yes });
  }
  let chart = modelChart;
  if (chain) {
    // Pool price history (recorded every ~30 s by the API), starting at the opening price.
    const rows = await sql<{ ts: Date; yes_price: number }[]>`
      select ts, yes_price from pool_samples where market_pda = ${chain.market_pda} and ts >= ${new Date(start)} and ts <= ${new Date(end)} order by ts`;
    chart = [
      { t: iso(start), p: outcomes[0]!.open ?? outcomes[0]!.yes },
      ...rows.map((r) => ({ t: r.ts.toISOString(), p: r.yes_price })),
    ];
    if (started) chart.push({ t: iso(Math.min(now, end)), p: outcomes[0]!.yes });
  }
  return {
    ...market,
    detail: {
      kind: "pulse",
      count,
      universe: UNIVERSE_NAME,
      model: {
        eWin: model.eWin, mHat: model.mHat, mu: model.mu, sd: model.sd, line: frozenLine, p0: probOver(model, frozenLine, 0, 1),
        daysUsed: model.daysUsed, quartiles: model.quartiles, nObs: model.nObs, eObs: model.eObs, cv: model.cv, warnings: model.warnings,
        pricedAt: iso(Math.min(now, start - CREATE_LEAD)),
      },
      costToRigUsd: COST_PER_GRADUATION_USD,
      chart,
      modelChart,
      track: hours === 1 ? await trackRecord(now).catch((e) => (console.error("track record:", e), null)) : null,
      graduations: grads
        .slice(-60)
        .reverse()
        .map((g) => ({ mint: g.mint, t: g.block_time.toISOString(), signature: g.signature, symbol: g.symbol, image: g.image_url, mayhem: g.is_mayhem })),
    },
  };
}

/**
 * Track record: for each of the last 24 complete hours, the line and P0 the model set 10 minutes
 * before the hour (point-in-time, using only data available then) against the real count. A fair
 * model has YES about as often as its mean P0 and a Brier score below a coin flip's 0.25. Hours
 * listed on-chain use their frozen spec line and on-chain outcome.
 */
async function trackRecord(now: number): Promise<TrackRecord> {
  return memo(`track:${Math.floor(now / HOUR)}`, HOUR, async () => {
    const cov = await coverage();
    const lastEnd = Math.min(Math.floor(now / HOUR) * HOUR, cov.to ? Math.floor(cov.to.getTime() / HOUR) * HOUR : 0);
    const rows: TrackRow[] = [];
    for (let start = lastEnd - 24 * HOUR; start < lastEnd; start += HOUR) {
      // Past hours never change: memoize each one for a day.
      rows.push(await memo(`track-row:${start}`, 24 * HOUR, async () => {
        const end = start + HOUR;
        const [chain, model, count] = await Promise.all([
          onchainFor(start, end),
          priceM1({ start: new Date(start), end: new Date(end), now: new Date(start - CREATE_LEAD), universe }),
          windowCount(new Date(start), new Date(end), universe),
        ]);
        const line = chain ? Number(chain.line) : model.line;
        const p0 = chain?.p0 ?? model.p0;
        const outcome = chain?.outcome ?? (count > line ? "YES" : "NO");
        return { start: iso(start), line, p0, count, outcome, onchain: !!chain?.outcome };
      }));
    }
    const yes = rows.filter((r) => r.outcome === "YES").length;
    const meanP0 = rows.reduce((s, r) => s + r.p0, 0) / (rows.length || 1);
    const brier = rows.reduce((s, r) => s + (r.p0 - (r.outcome === "YES" ? 1 : 0)) ** 2, 0) / (rows.length || 1);
    return { rows: rows.reverse(), yes, meanP0, brier };
  });
}

// ---------------------------------------------------------------- duel (M3)

export const ALLOWLIST = [
  // phoenixUnits: tokens per Phoenix contract unit (kBONK = 1,000 BONK), for display prices only.
  { symbol: "FARTCOIN", mint: "9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump", phoenix: "FARTCOIN", phoenixUnits: 1 },
  { symbol: "PUMP", mint: "pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn", phoenix: "PUMP", phoenixUnits: 1 },
  { symbol: "BONK", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", phoenix: "kBONK", phoenixUnits: 1000 },
  { symbol: "RAY", mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R", phoenix: "RAY", phoenixUnits: 1 },
  { symbol: "JUP", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", phoenix: "JUP", phoenixUnits: 1 },
  { symbol: "WIF", mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", phoenix: null, phoenixUnits: 1 },
  { symbol: "POPCAT", mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", phoenix: null, phoenixUnits: 1 },
  { symbol: "PENGU", mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", phoenix: null, phoenixUnits: 1 },
] as const;
export const DUELS: [string, string][] = [
  ["FARTCOIN", "PUMP"],
  ["FARTCOIN", "BONK"],
  ["PUMP", "BONK"],
  // Launchpad war: pump.fun vs Raydium LaunchLab vs Jupiter.
  ["PUMP", "RAY"],
  ["PUMP", "JUP"],
];
const DUEL_HOURS = 4;
const DUEL_END_TWAP = 20 * MIN; // trading stops at T − W (PLAN §4 M3)
const DUEL_REF_WINDOW = HOUR; // reference TWAP over [start − 60m, start), known before trading opens
const DEFAULT_SIGMA = 0.016; // ln-ratio σ per √hour until we have recorded history

/**
 * Where a duel's prices come from. Phoenix mark-price candles when both legs have a Phoenix perp
 * (public history, so the outcome is re-computable by anyone); otherwise signed Pyth updates if
 * recorded (needs a paid key for memecoins); otherwise DexScreener, display only.
 */
type PriceSource = "phoenix" | "pyth" | "dexscreener";
type Leg = (typeof ALLOWLIST)[number];

async function priceAt(src: PriceSource, leg: Leg, t: number, toleranceMs: number) {
  const [r] =
    src === "pyth"
      ? await sql<{ p: number }[]>`
          select price p from pyth_samples where symbol = ${leg.symbol} and publish_time >= ${new Date(t)} and publish_time < ${new Date(t + toleranceMs)}
          order by publish_time limit 1`
      : await sql<{ p: number }[]>`
          select price_usd p from price_samples where mint = ${leg.mint} and ts >= ${new Date(t)} and ts < ${new Date(t + toleranceMs)} order by ts limit 1`;
  return r?.p ?? null;
}

async function latestPrice(src: PriceSource, leg: Leg, now: number) {
  const [r] =
    src === "pyth"
      ? await sql<{ p: number }[]>`
          select price p from pyth_samples where symbol = ${leg.symbol} and publish_time > ${new Date(now - 5 * MIN)} order by publish_time desc limit 1`
      : await sql<{ p: number | null }[]>`select price_usd p from token_meta where mint = ${leg.mint}`;
  return r?.p ?? null;
}

async function series(src: PriceSource, leg: Leg, from: number, to: number) {
  return src === "pyth"
    ? sql<{ ts: Date; price_usd: number }[]>`
        select publish_time ts, price price_usd from pyth_samples where symbol = ${leg.symbol} and publish_time >= ${new Date(from)} and publish_time < ${new Date(to)}
        order by publish_time`
    : sql<{ ts: Date; price_usd: number }[]>`
        select ts, price_usd from price_samples where mint = ${leg.mint} and ts >= ${new Date(from)} and ts < ${new Date(to)} order by ts`;
}

/** Phoenix if both legs have a perp; else Pyth if both legs have a recorded sample at the start. */
async function duelSource(a: Leg, b: Leg, start: number, now: number): Promise<PriceSource> {
  if (a.phoenix && b.phoenix) return "phoenix";
  if (!pythEnabled()) return "dexscreener";
  const at = (l: Leg) => (now >= start ? priceAt("pyth", l, start, 5 * MIN) : latestPrice("pyth", l, now));
  const [pa, pb] = await Promise.all([at(a), at(b)]);
  return pa != null && pb != null ? "pyth" : "dexscreener";
}

/** σ of ln(A/B) per √hour from the last 24 h of 5-minute buckets. */
async function pairSigma(src: PriceSource, a: Leg, b: Leg, now: number) {
  return memo(`sigma:${src}:${a.symbol}:${b.symbol}`, 10 * MIN, async () => {
    const from = new Date(now - 24 * HOUR);
    const rows =
      src === "phoenix"
        ? await phoenixPairBars(a, b, from.getTime(), now)
        : src === "pyth"
        ? await sql<{ bucket: Date; pa: number; pb: number }[]>`
            with s as (
              select date_bin('5 minutes', publish_time, timestamp '2000-01-01') as bucket, symbol k, avg(price) as p
              from pyth_samples where symbol in (${a.symbol}, ${b.symbol}) and publish_time >= ${from} group by 1, 2)
            select x.bucket, x.p as pa, y.p as pb from s x join s y on x.bucket = y.bucket and x.k = ${a.symbol} and y.k = ${b.symbol} order by 1`
        : await sql<{ bucket: Date; pa: number; pb: number }[]>`
            with s as (
              select date_bin('5 minutes', ts, timestamp '2000-01-01') as bucket, mint k, avg(price_usd) as p
              from price_samples where mint in (${a.mint}, ${b.mint}) and ts >= ${from} group by 1, 2)
            select x.bucket, x.p as pa, y.p as pb from s x join s y on x.bucket = y.bucket and x.k = ${a.mint} and y.k = ${b.mint} order by 1`;
    // Only steps between adjacent 5-minute buckets: a recording gap is not a 5-minute move.
    const d: number[] = [];
    for (let i = 1; i < rows.length; i++)
      if (rows[i]!.bucket.getTime() - rows[i - 1]!.bucket.getTime() === 5 * MIN)
        d.push(Math.log(rows[i]!.pa / rows[i]!.pb) - Math.log(rows[i - 1]!.pa / rows[i - 1]!.pb));
    if (d.length < 36) return DEFAULT_SIGMA; // < 3 h of history
    // Robust σ (1.4826 · MAD): one bad print that jumps and snaps back must not double the hedge size.
    const median = (xs: number[]) => {
      const s = [...xs].sort((x, y) => x - y);
      const m = s.length >> 1;
      return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
    };
    const mid = median(d);
    const sd5 = 1.4826 * median(d.map((v) => Math.abs(v - mid)));
    return Math.max(0.004, sd5 * Math.sqrt(12));
  });
}

/** 5-minute Phoenix mark closes of both legs, joined on bar time (for σ). */
async function phoenixPairBars(a: Leg, b: Leg, from: number, to: number) {
  const [xa, xb] = await Promise.all([markBars(a.phoenix!, from, to, "5m"), markBars(b.phoenix!, from, to, "5m")]);
  const byT = new Map(xb.map((x) => [x.t, x.mark]));
  return xa.filter((x) => byT.has(x.t)).map((x) => ({ bucket: new Date(x.t), pa: x.mark, pb: byT.get(x.t)! }));
}

/**
 * Reference and current price of one leg. Phoenix: ref = mean final 1-minute mark over
 * [start − 60m, start); current = live mark, or after the end the mean over [end − W, end), which
 * is exactly what the resolver uses.
 */
async function legPrices(src: PriceSource, leg: Leg, start: number, end: number, now: number) {
  if (src === "phoenix") {
    const ref = now >= start ? ((await markTwap(leg.phoenix!, start - DUEL_REF_WINDOW, start))?.twap ?? null) : null;
    const cur = now >= end ? ((await markTwap(leg.phoenix!, end - DUEL_END_TWAP, end))?.twap ?? null) : (await phoenixPerp(leg.phoenix!)).mark;
    return { ref, cur, units: leg.phoenixUnits };
  }
  const ref = now >= start ? await priceAt(src, leg, start, 5 * MIN) : null;
  return { ref, cur: await latestPrice(src, leg, now), units: 1 };
}

async function legSeries(src: PriceSource, leg: Leg, from: number, to: number): Promise<{ t: number; p: number }[]> {
  if (src === "phoenix") return (await markBars(leg.phoenix!, from, to, "1m")).map((b) => ({ t: b.t, p: b.mark }));
  return (await series(src, leg, from, to)).map((r) => ({ t: r.ts.getTime(), p: r.price_usd }));
}

async function duel(aSym: string, bSym: string, start: number, now: number, withDetail: boolean): Promise<BoardDetail> {
  const A = ALLOWLIST.find((x) => x.symbol === aSym)!;
  const B = ALLOWLIST.find((x) => x.symbol === bSym)!;
  const end = start + DUEL_HOURS * HOUR;
  const tradingEnd = end - DUEL_END_TWAP;
  const started = now >= start;
  const [metaA, metaB] = await Promise.all([A, B].map(async (x) => {
    const [m] = await sql<{ image_url: string | null; price_usd: number | null; market_cap: number | null }[]>`select image_url, price_usd, market_cap from token_meta where mint = ${x.mint}`;
    return m ?? null;
  }));
  const src = await duelSource(A, B, start, now);
  const chain = await duelOnchain(A.symbol, B.symbol, start);
  const [pa, pb] = await Promise.all([legPrices(src, A, start, end, now), legPrices(src, B, start, end, now)]);
  const [refA, refB, curA, curB] = [pa.ref, pb.ref, pa.cur, pb.cur];
  const sigma = await pairSigma(src, A, B, now);
  const retA = refA && curA ? Math.log(curA / refA) : null;
  const retB = refB && curB ? Math.log(curB / refB) : null;
  const leftH = Math.max(0, (end - Math.max(now, start)) / HOUR);
  const pLive = (d: number, hLeft: number) => (hLeft <= 0 ? (d > 0 ? 1 : 0) : normCdf(d / (sigma * Math.sqrt(hLeft))));
  const fair = started && retA != null && retB != null ? pLive(retA - retB, leftH) : 0.5;
  // Listed duel: its price is the pm-AMM pool price; the model value stays as the fair line.
  const pool = chain && !chain.outcome ? await poolState(chain.market_pda) : null;
  const yes = chain?.outcome ? (chain.outcome === "YES" ? 1 : 0) : pool ? pool.yesPrice : fair;
  const source: Outcome["source"] = chain && (pool || chain.outcome) ? "pool" : "model";
  const status: BoardMarket["status"] = chain?.outcome ? "resolved" : now >= end ? "closed" : started ? "live" : "upcoming";

  const market: BoardMarket = {
    id: `duel-${DUEL_HOURS}h-${A.symbol}-${B.symbol}-${idStamp(start)}`,
    family: "duel",
    category: "Duels",
    title: `${A.symbol} vs ${B.symbol}: who performs better ${hhmm(start)}–${hhmm(end)} UTC?`,
    subtitle:
      src === "phoenix"
        ? `Relative return on the Phoenix mark price, ${DUEL_HOURS}h · opens at 50% by construction · hedge both legs on Phoenix`
        : `Relative return, ${DUEL_HOURS}h · opens at 50% by construction`,
    status,
    listing: chain ? "onchain" : "preview",
    onchain: chain ? { pda: chain.market_pda, specHash: chain.spec_hash, outcome: chain.outcome } : null,
    window: { start: iso(start), end: iso(end) },
    tradingEnd: iso(tradingEnd),
    outcomes: [
      { key: "a", label: A.symbol, yes, open: 0.5, primary: true, model: fair, source },
      { key: "b", label: B.symbol, yes: 1 - yes, open: 0.5, model: 1 - fair, source },
    ],
    stat:
      retA != null && retB != null
        ? { label: "Spread", value: `${((retA - retB) * 100).toFixed(2)} pts` }
        : { label: "Opens", value: `${hhmm(start)} UTC` },
    icons: [metaA?.image_url, metaB?.image_url].filter((x): x is string => !!x),
    seedUsdc: SEED_CAP,
  };
  if (!withDetail) return market as BoardDetail;

  const chart: ChartPoint[] = [];
  if (started && refA && refB) {
    const [sa, sb] = await Promise.all([legSeries(src, A, start, Math.min(now, end)), legSeries(src, B, start, Math.min(now, end))]);
    let j = 0;
    for (const x of sa) {
      while (j + 1 < sb.length && sb[j + 1]!.t <= x.t) j++;
      const y = sb[j];
      if (!y || Math.abs(y.t - x.t) > 2 * MIN) continue;
      chart.push({ t: iso(x.t), p: pLive(Math.log(x.p / refA) - Math.log(y.p / refB), (end - x.t) / HOUR) });
    }
  }
  const perps = await Promise.all([A, B].map((x) => (x.phoenix ? phoenixPerp(x.phoenix) : Promise.resolve(null))));
  // Display prices per token (kBONK quotes 1,000 BONK); returns are unit-free.
  const perToken = (p: number | null, units: number) => (p == null ? null : p / units);
  const leg = (x: Leg, m: typeof metaA, lp: typeof pa, ret: number | null, perp: PhoenixPerp | null): DuelLeg => ({
    symbol: x.symbol, mint: x.mint, image: m?.image_url ?? null, price: perToken(lp.cur, lp.units), ref: perToken(lp.ref, lp.units), ret,
    marketCap: m?.market_cap ?? null, phoenix: x.phoenix, perp,
  });
  return {
    ...market,
    detail: {
      kind: "duel",
      legs: [leg(A, metaA, pa, retA, perps[0]!), leg(B, metaB, pb, retB, perps[1]!)],
      sigmaPerSqrtH: sigma,
      chart,
      refWindow: src === "phoenix" ? `${hhmm(start - DUEL_REF_WINDOW)}–${hhmm(start)} UTC` : `${hhmm(start)}–${hhmm(start + 5 * MIN)} UTC`,
      priceSource: src,
    },
  };
}

/** The on-chain market for this duel block, if the engine listed one (YES = leg A outperforms). */
async function duelOnchain(a: string, b: string, start: number) {
  const [row] = await sql<{ spec_hash: string; market_pda: string; outcome: "YES" | "NO" | null }[]>`
    select spec_hash, market_pda, outcome from markets
    where template = 'duel_return' and window_start = ${new Date(start)}
      and spec->'universe'->'legs'->0->>'symbol' = ${a} and spec->'universe'->'legs'->1->>'symbol' = ${b}
      and status in ('created', 'resolving', 'resolved')
    order by status = 'resolved' desc limit 1`;
  return row ?? null;
}

// ---------------------------------------------------------------- board + lookup

export async function board(now = Date.now()): Promise<BoardMarket[]> {
  return memo("board", 10_000, async () => {
    const H = Math.floor(now / HOUR) * HOUR;
    // Current 6h block while it is still open for most of its life, otherwise the next one.
    const sixNow = Math.floor(now / (6 * HOUR)) * 6 * HOUR;
    const six = now - sixNow < 3 * HOUR ? sixNow : sixNow + 6 * HOUR;
    const block = Math.floor(now / (DUEL_HOURS * HOUR)) * DUEL_HOURS * HOUR;
    // Decide every duel's block first: no promise may sit unobserved across an await, or a
    // rejection in it would be an unhandled rejection and take the process down.
    const duelStarts: [string, string, number][] = [];
    for (const [a, b] of DUELS) {
      // Live block only if its reference prices exist (Phoenix history always has them; our own
      // recorders only if they were running at the start).
      const A = ALLOWLIST.find((x) => x.symbol === a)!;
      const B = ALLOWLIST.find((x) => x.symbol === b)!;
      const src = await duelSource(A, B, block, now);
      const hasRef = src === "phoenix" || (await priceAt(src, A, block, 5 * MIN)) != null;
      duelStarts.push([a, b, hasRef && now < block + DUEL_HOURS * HOUR - DUEL_END_TWAP ? block : block + DUEL_HOURS * HOUR]);
    }
    const settled = await Promise.allSettled([
      pulse(1, H, now, false),
      pulse(1, H + HOUR, now, false),
      pulse(6, six, now, false),
      ...duelStarts.map(([a, b, s]) => duel(a, b, s, now, false)),
    ]);
    return settled.flatMap((s) => (s.status === "fulfilled" ? [s.value as BoardMarket] : (console.error("board item failed:", s.reason), [])));
  });
}

/** Detail by board id, or by the spec hash / PDA of an on-chain market. */
export async function boardMarket(id: string, now = Date.now()): Promise<BoardDetail | null> {
  let m = /^pulse-(1|6)h-(\d{10})$/.exec(id);
  if (!m) {
    const [row] = await sql<{ window_start: Date; window_end: Date; template: string; a: string | null; b: string | null }[]>`
      select window_start, window_end, template,
             spec->'universe'->'legs'->0->>'symbol' as a, spec->'universe'->'legs'->1->>'symbol' as b
      from markets where spec_hash = ${id} or market_pda = ${id} limit 1`;
    if (row?.template === "duel_return" && row.a && row.b) id = `duel-${DUEL_HOURS}h-${row.a}-${row.b}-${idStamp(row.window_start.getTime())}`;
    else if (row) {
      const h = Math.round((row.window_end.getTime() - row.window_start.getTime()) / HOUR);
      if (h === 1 || h === 6) m = /^pulse-(1|6)h-(\d{10})$/.exec(`pulse-${h}h-${idStamp(row.window_start.getTime())}`);
    }
  }
  if (m) return memo(`d:${m[0]}`, 5_000, () => pulse(Number(m![1]) as 1 | 6, fromStamp(m![2]!), now, true));
  const d = /^duel-4h-([A-Za-z]+)-([A-Za-z]+)-(\d{10})$/.exec(id);
  if (d && ALLOWLIST.some((x) => x.symbol === d[1]) && ALLOWLIST.some((x) => x.symbol === d[2]))
    return memo(`d:${id}`, 5_000, () => duel(d[1]!, d[2]!, fromStamp(d[3]!), now, true));
  return null;
}

// ---------------------------------------------------------------- background jobs (API process)

async function recordPrices() {
  const toks = await fetchTokens(ALLOWLIST.map((x) => x.mint));
  const now = new Date();
  for (const t of toks.values()) {
    if (t.priceUsd != null) await sql`insert into price_samples (mint, ts, price_usd, source) values (${t.mint}, ${now}, ${t.priceUsd}, 'dexscreener') on conflict do nothing`;
    await upsertMeta(t);
  }
}

async function upsertMeta(t: DexToken) {
  await sql`
    insert into token_meta (mint, symbol, name, image_url, price_usd, liquidity_usd, market_cap, source, updated_at)
    values (${t.mint}, ${t.symbol}, ${t.name}, ${t.imageUrl}, ${t.priceUsd}, ${t.liquidityUsd}, ${t.marketCap}, 'dexscreener', now())
    on conflict (mint) do update set symbol = excluded.symbol, name = excluded.name, image_url = coalesce(excluded.image_url, token_meta.image_url),
      price_usd = excluded.price_usd, liquidity_usd = excluded.liquidity_usd, market_cap = excluded.market_cap, source = excluded.source, updated_at = now()`;
}

/** Names/logos for the latest graduations (refresh each mint at most every 5 minutes). */
async function fillGraduationMeta() {
  const rows = await sql<{ mint: string }[]>`
    select g.mint from graduations g left join token_meta m using (mint)
    where m.mint is null or m.updated_at < now() - interval '5 minutes'
    order by g.block_time desc limit 60`;
  if (!rows.length) return;
  const toks = await fetchTokens(rows.map((r) => r.mint));
  for (const t of toks.values()) await upsertMeta(t);
  // Mints DexScreener doesn't know yet: remember we tried, so we don't hammer them.
  for (const { mint } of rows)
    if (!toks.has(mint))
      await sql`insert into token_meta (mint, source, updated_at) values (${mint}, 'none', now()) on conflict (mint) do update set updated_at = now()`;
}

/** Pool price of every live on-chain market, for the board charts. */
async function recordPoolPrices() {
  const rows = await sql<{ market_pda: string }[]>`
    select market_pda from markets
    where status in ('created', 'resolving') and market_pda is not null and window_end > now() - interval '15 minutes'`;
  const now = new Date();
  for (const { market_pda } of rows) {
    const s = await poolState(market_pda);
    if (s && !s.resolved) await sql`insert into pool_samples (market_pda, ts, yes_price) values (${market_pda}, ${now}, ${s.yesPrice}) on conflict do nothing`;
  }
}

export function startBoardJobs() {
  const every = (ms: number, name: string, fn: () => Promise<void>) => {
    const run = () => fn().catch((e) => console.error(`${name}:`, (e as Error).message));
    run();
    setInterval(run, ms);
  };
  every(30_000, "recordPrices", recordPrices);
  every(60_000, "fillGraduationMeta", fillGraduationMeta);
  every(30_000, "recordPoolPrices", recordPoolPrices);
  if (!pythEnabled()) {
    console.log("Pyth recorder off (no PYTH_API_KEY). Duels with Phoenix legs settle on Phoenix mark-price candles.");
    return;
  }
  every(60_000, "recordPyth", async () => void (await recordPyth()));
  // σ needs ≥ 3 h of 5-minute history: fill the last 48 h once if we have less than a day.
  void (async () => {
    const [r] = await sql<{ n: number }[]>`select count(distinct date_trunc('hour', publish_time))::int n from pyth_samples where publish_time > now() - interval '48 hours'`;
    if ((r?.n ?? 0) < 24) console.log(`pyth backfill: ${await backfillPyth(48)} samples`);
  })().catch((e) => console.error("pyth backfill:", (e as Error).message));
}
