// M3 duels on-chain: spec builder + resolver evidence, both from Phoenix mark-price candles.
//
// The board (board/board.ts) shows the live probability; this file fixes the rules in a spec
// before trading and recomputes the outcome after the window from public candles only, so
// `pnpm verify` gets the same evidence hash as the resolver.
import { canonicalJson, duelReturnSpec, sha256Hex, type DuelReturnSpec } from "@ror/shared";
import { markBars, type MarkBar } from "../board/phoenix.ts";

const MIN = 60_000;
const HOUR = 60 * MIN;
export const DUEL_HOURS = 4;
export const DUEL_REF_MS = HOUR; // reference TWAP over [start − 60m, start)
export const DUEL_END_MS = 20 * MIN; // end TWAP over [end − 20m, end); trading stops at end − 20m
export const MIN_BAR_SHARE = 0.9;

export type DuelLegInput = { symbol: string; phoenix: string; mint: string };

const iso = (t: number) => new Date(t).toISOString();
const hhmm = (t: number) => iso(t).slice(11, 16);

export function buildDuelSpec(a: DuelLegInput, b: DuelLegInput, start: number, opts: { seedUsdc: number; generator: string }): DuelReturnSpec {
  const end = start + DUEL_HOURS * HOUR;
  const tradingEnd = end - DUEL_END_MS;
  return duelReturnSpec.parse({
    v: 1,
    template: "duel_return",
    title: `${a.symbol} vs ${b.symbol}: does ${a.symbol} outperform ${b.symbol} ${hhmm(start)}–${hhmm(end)} UTC (${iso(start).slice(0, 10)})?`,
    shortName: `Duel ${a.symbol}>${b.symbol} ${iso(start).slice(5, 10)} ${hhmm(start)}Z`.slice(0, 64),
    universe: {
      type: "phoenix_mark",
      source: "phoenix.trade candles v2, markClose, timeframe 1m, isFinal",
      legs: [a, b].map((x) => ({ symbol: x.symbol, phoenix: x.phoenix, mint: x.mint })),
    },
    metric: {
      ref: { from: iso(start - DUEL_REF_MS), to: iso(start) },
      end: { from: iso(end - DUEL_END_MS), to: iso(end) },
      minBarShare: MIN_BAR_SHARE,
    },
    aggregate: "return_diff",
    window: { start: iso(start), end: iso(end), slotRule: "first_slot_blockTime_gte" },
    trading: { endTs: iso(tradingEnd) },
    resolve: { op: ">", line: 0, tie: "NO", fallback: "NO", after: "end+180s" },
    pricing: { model: "duel_symmetric_v1", p0: 0.5 },
    seed: { usdc: opts.seedUsdc },
    createdBy: { generator: opts.generator, ai: null },
  });
}

type WindowEvidence = { from: string; to: string; bars: MarkBar[]; twap: number };
export type DuelEvidence = {
  v: 1;
  template: "duel_return";
  specHash: string;
  source: string;
  legs: { symbol: string; phoenix: string; ref: WindowEvidence; end: WindowEvidence; ret: number }[];
  diff: number;
  rule: { op: string; line: number };
  outcome: "YES" | "NO";
};

async function twapWindow(phoenix: string, w: { from: string; to: string }, minShare: number): Promise<WindowEvidence> {
  const from = Date.parse(w.from);
  const to = Date.parse(w.to);
  const bars = await markBars(phoenix, from, to, "1m");
  const expected = Math.round((to - from) / MIN);
  if (bars.length < Math.ceil(expected * minShare)) throw new Error(`${phoenix}: ${bars.length}/${expected} final 1m bars in ${w.from}–${w.to}`);
  return { from: w.from, to: w.to, bars, twap: bars.reduce((s, b) => s + b.mark, 0) / bars.length };
}

/** Recompute a duel from public Phoenix candles. Throws if a window has too few final bars. */
export async function evaluateDuel(spec: DuelReturnSpec, specHash: string) {
  const legs = [];
  for (const leg of spec.universe.legs) {
    const ref = await twapWindow(leg.phoenix, spec.metric.ref, spec.metric.minBarShare);
    const end = await twapWindow(leg.phoenix, spec.metric.end, spec.metric.minBarShare);
    legs.push({ symbol: leg.symbol, phoenix: leg.phoenix, ref, end, ret: Math.log(end.twap / ref.twap) });
  }
  const diff = legs[0]!.ret - legs[1]!.ret;
  const { op, line, tie } = spec.resolve;
  const outcome: "YES" | "NO" = diff === line ? tie : (op === ">" ? diff > line : diff >= line) ? "YES" : "NO";
  const evidence: DuelEvidence = {
    v: 1,
    template: "duel_return",
    specHash,
    source: spec.universe.source,
    legs,
    diff,
    rule: { op, line },
    outcome,
  };
  return { evidence, evidenceHash: sha256Hex(canonicalJson(evidence)) };
}
