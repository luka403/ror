// M1 Graduation Pulse pricing (PLAN §4):
//   baseline b(h) = trimmed mean of the same-UTC-hour count over the last 7 days (drop min & max)
//   regime   m̂ = (a0 + N_obs) / (a0 + E_obs), last 48 h, weights 2^(−age/3h), a0 = 11, clip [1/3, 3]
//   G ~ NegBin(μ = m̂·E_win, Var = μ + μ²·(CV² + 1/(a0 + N_obs)))
//   line = median + 0.5 ; P0 = P(G > line) = 1 − F(median)
import { sha256Hex } from "@ror/shared";
import { NegBin } from "./negbin.ts";
import { coverage, hourlyCounts, type M1Universe } from "./counts.ts";

const HOUR = 3_600_000;
export const M1_PARAMS = { a0: 11, halfLifeH: 3, regimeLookbackH: 48, clip: [1 / 3, 3] as const, baselineDays: 7, cv1h: 0.1, cv6h: 0.15 };

export type M1Price = {
  window: { start: string; end: string };
  universe: M1Universe;
  eWin: number;
  mHat: number;
  clipped: boolean;
  nObs: number;
  eObs: number;
  mu: number;
  variance: number;
  sd: number;
  cv: number;
  median: number;
  line: number;
  p0: number;
  initialPriceBps: number;
  quartiles: [number, number, number];
  baselineByHour: Record<number, { values: number[]; b: number }>;
  daysUsed: number;
  inputsHash: string;
  warnings: string[];
};

function trimmedMean(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const t = s.length >= 4 ? s.slice(1, -1) : s;
  return t.reduce((a, b) => a + b, 0) / t.length;
}

/** Split [start, end) into UTC-hour segments with the fraction of each hour covered. */
function hourSegments(start: number, end: number): { hourStart: number; frac: number }[] {
  const out: { hourStart: number; frac: number }[] = [];
  for (let h = Math.floor(start / HOUR) * HOUR; h < end; h += HOUR) {
    const a = Math.max(start, h);
    const b = Math.min(end, h + HOUR);
    if (b > a) out.push({ hourStart: h, frac: (b - a) / HOUR });
  }
  return out;
}

export async function priceM1(opts: { start: Date; end: Date; now?: Date; universe: M1Universe }): Promise<M1Price> {
  const now = (opts.now ?? new Date()).getTime();
  const start = opts.start.getTime();
  const end = opts.end.getTime();
  const warnings: string[] = [];
  const cov = await coverage();
  const nowHour = Math.floor(now / HOUR) * HOUR;
  // Counts after the indexer's complete tip are unknown, not zero: use data only up to there.
  const dataEnd = cov.to ? Math.min(now, cov.to.getTime()) : now;
  const dataHour = Math.floor(dataEnd / HOUR) * HOUR;

  // History we may use: complete hours inside DB coverage, before `now`.
  const histFrom = Math.max(nowHour - M1_PARAMS.baselineDays * 24 * HOUR, cov.from ? Math.ceil(cov.from.getTime() / HOUR) * HOUR : nowHour);
  if (!cov.to || cov.to.getTime() < now - 10 * 60_000) warnings.push(`indexer tip is stale (${cov.to?.toISOString() ?? "none"})`);
  const counts = await hourlyCounts(new Date(histFrom), new Date(now), opts.universe);
  const countAt = (h: number) => counts.get(h) ?? 0;

  // b(h) per UTC hour-of-day from complete hours in [histFrom, nowHour).
  const byHod = new Map<number, number[]>();
  const hoursByHod = new Map<number, number[]>();
  for (let h = histFrom; h < dataHour; h += HOUR) {
    const hod = new Date(h).getUTCHours();
    byHod.set(hod, [...(byHod.get(hod) ?? []), countAt(h)]);
    hoursByHod.set(hod, [...(hoursByHod.get(hod) ?? []), h]);
  }
  /** Baseline for a past hour `h` that leaves `h` itself out, so the regime factor isn't pulled toward 1. */
  const bExcluding = (h: number) => {
    const hod = new Date(h).getUTCHours();
    const hs = hoursByHod.get(hod) ?? [];
    return trimmedMean(hs.filter((x) => x !== h).map(countAt));
  };
  const daysUsed = Math.min(...[...Array(24).keys()].map((hod) => byHod.get(hod)?.length ?? 0));
  if (daysUsed < M1_PARAMS.baselineDays) warnings.push(`baseline uses ${daysUsed} day(s) per hour, want ${M1_PARAMS.baselineDays}`);
  if (daysUsed < 1) throw new Error("not enough indexed history for a baseline (need ≥1 full day)");
  const b = (hod: number) => trimmedMean(byHod.get(hod) ?? []);
  const baselineByHour: M1Price["baselineByHour"] = {};
  for (const [hod, values] of byHod) baselineByHour[hod] = { values, b: b(hod) };

  // Expected count in the target window.
  const eWin = hourSegments(start, end).reduce((s, seg) => s + seg.frac * b(new Date(seg.hourStart).getUTCHours()), 0);

  // Regime factor over the last 48 h, incl. the current partial hour.
  let nObs = 0;
  let eObs = 0;
  const regFrom = Math.max(histFrom, nowHour - M1_PARAMS.regimeLookbackH * HOUR);
  for (let h = regFrom; h <= dataHour; h += HOUR) {
    const segEnd = Math.min(h + HOUR, dataEnd);
    if (segEnd <= h) continue;
    const frac = (segEnd - h) / HOUR;
    const ageH = (now - (h + segEnd) / 2) / HOUR;
    const w = 2 ** (-ageH / M1_PARAMS.halfLifeH);
    const base = bExcluding(h);
    if (!Number.isFinite(base)) continue; // no other day for this hour yet
    nObs += w * countAt(h);
    eObs += w * frac * base;
  }
  const rawM = (M1_PARAMS.a0 + nObs) / (M1_PARAMS.a0 + eObs);
  const mHat = Math.min(M1_PARAMS.clip[1], Math.max(M1_PARAMS.clip[0], rawM));
  const clipped = mHat !== rawM;
  if (clipped) warnings.push(`regime factor clipped (${rawM.toFixed(2)}): pause creation`);

  const cv = end - start >= 6 * HOUR ? M1_PARAMS.cv6h : M1_PARAMS.cv1h;
  const mu = mHat * eWin;
  const variance = mu + mu * mu * (cv * cv + 1 / (M1_PARAMS.a0 + nObs));
  const dist = new NegBin(mu, variance);
  const median = dist.quantile(0.5);
  const line = median + 0.5;
  const p0 = 1 - dist.cdf(median);
  const initialPriceBps = Math.round(p0 * 10_000);
  if (p0 < 0.15 || p0 > 0.85) warnings.push(`P0 ${p0.toFixed(3)} outside listing band [0.15, 0.85]`);

  const result: Omit<M1Price, "inputsHash"> = {
    window: { start: opts.start.toISOString(), end: opts.end.toISOString() },
    universe: opts.universe,
    eWin, mHat, clipped, nObs, eObs, mu, variance, sd: Math.sqrt(variance), cv, median, line, p0, initialPriceBps,
    quartiles: [dist.quantile(0.25), median, dist.quantile(0.75)],
    baselineByHour, daysUsed, warnings,
  };
  // Hash of every model input, so the spec can commit to them.
  const inputsHash = sha256Hex(JSON.stringify({ params: M1_PARAMS, counts: [...counts.entries()].sort(), now, universe: opts.universe }));
  return { ...result, inputsHash };
}
