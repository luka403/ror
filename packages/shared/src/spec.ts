// Market spec v1: one JSON document per market. Its sha256 is the market's identity:
// the first 48 bits become the pm-AMM marketId, and the full hash goes into a Memo
// in the create tx so anyone can check that the spec was fixed before trading began.
import { createHash } from "node:crypto";
import { z } from "zod";

const isoTs = z.iso.datetime();

const resolveRule = z.object({
  op: z.enum([">", ">="]),
  line: z.number(),
  tie: z.enum(["YES", "NO"]),
  /** Outcome if the resolver cannot evaluate the metric (pm-AMM has no void). */
  fallback: z.enum(["YES", "NO"]),
  /** Delay after window end before resolving, e.g. "end+180s". */
  after: z.string(),
});

const common = {
  v: z.literal(1),
  title: z.string().min(1).max(200),
  /** pm-AMM name field (1..64 bytes on-chain). */
  shortName: z.string().min(1).max(64),
  window: z.object({ start: isoTs, end: isoTs, slotRule: z.literal("first_slot_blockTime_gte") }),
  trading: z.object({ endTs: isoTs }),
  resolve: resolveRule,
  pricing: z.object({ model: z.string(), p0: z.number().min(0.01).max(0.99) }).catchall(z.unknown()),
  seed: z.object({ usdc: z.number().positive() }).catchall(z.unknown()),
  createdBy: z.object({ generator: z.string(), ai: z.string().nullable() }),
};

export const countEventsSpec = z.object({
  ...common,
  template: z.literal("count_events"),
  universe: z.object({
    type: z.literal("pump_program_mints"),
    programs: z.object({ pump: z.string(), pumpAmm: z.string() }),
    idlCommit: z.string(),
    globalFingerprint: z.string(),
    quoteMints: z.array(z.string()).min(1),
    excludeMayhem: z.boolean(),
  }),
  metric: z.object({
    event: z.literal("CompletePumpAmmMigrationEvent"),
    enumerateVia: z.string(),
    dedupe: z.literal("mint"),
  }),
  aggregate: z.literal("count"),
});

export const cohortSurvivalSpec = z.object({
  ...common,
  template: z.literal("cohort_survival"),
  universe: z.object({
    type: z.literal("frozen_mints"),
    dedupe: z.literal("creator"),
    mints: z.array(z.object({ mint: z.string(), canonicalPool: z.string(), creator: z.string(), pRef: z.number().positive() })).min(1),
  }),
  metric: z.object({
    price: z.literal("canonical_pool_post_trade"),
    ref: z.object({ fromSec: z.number(), toSec: z.number() }),
    twapSec: z.number().positive(),
    ratio: z.number().positive(),
  }),
  aggregate: z.literal("count_survivors"),
});

/**
 * M3 duel: does leg A's return beat leg B's over the window? Prices are Phoenix perp **mark-price**
 * 1-minute candles (final bars only), public history anyone can re-fetch. ret = ln(endTwap / refTwap);
 * YES iff ret_A − ret_B > line (line = 0). Both TWAPs are means of final 1m mark closes.
 */
export const duelReturnSpec = z.object({
  ...common,
  template: z.literal("duel_return"),
  universe: z.object({
    type: z.literal("phoenix_mark"),
    source: z.literal("phoenix.trade candles v2, markClose, timeframe 1m, isFinal"),
    legs: z.array(z.object({ symbol: z.string(), phoenix: z.string(), mint: z.string() })).length(2),
  }),
  metric: z.object({
    ref: z.object({ from: isoTs, to: isoTs }),
    end: z.object({ from: isoTs, to: isoTs }),
    /** Minimum share of 1-minute bars present in each TWAP window, else the resolver waits / falls back. */
    minBarShare: z.number().min(0).max(1),
  }),
  aggregate: z.literal("return_diff"),
});
export type DuelReturnSpec = z.infer<typeof duelReturnSpec>;

export const marketSpec = z.discriminatedUnion("template", [countEventsSpec, cohortSurvivalSpec, duelReturnSpec]);
export type MarketSpec = z.infer<typeof marketSpec>;
export type CountEventsSpec = z.infer<typeof countEventsSpec>;

/** JSON with object keys sorted recursively, so the hash does not depend on key order. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, sortKeys(v)]),
    );
  }
  return value;
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function specHash(spec: unknown): string {
  return sha256Hex(canonicalJson(spec));
}

/** pm-AMM marketId = first 48 bits of the spec hash (fits a JS safe integer and the on-chain u64). */
export function marketIdFromSpecHash(hash: string): number {
  return Number.parseInt(hash.slice(0, 12), 16);
}

export const memo = {
  spec: (hash: string) => `ror:v1:spec:${hash}`,
  resolve: (evidenceHash: string) => `ror:v1:resolve:${evidenceHash}`,
};
