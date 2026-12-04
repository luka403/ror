// Build an M1 (Graduation Pulse) spec from a priced window.
import {
  countEventsSpec,
  PUMP_AMM_PROGRAM_ID,
  PUMP_IDL_COMMIT,
  PUMP_PROGRAM_ID,
  PUMP_WITHDRAW_AUTHORITY,
  type CountEventsSpec,
} from "@ror/shared";
import type { M1Price } from "./model.ts";

/** $ to move the count by one: pull a ≥90% curve forward ≈ 3 SOL (PLAN §4 M1). */
export const COST_PER_GRADUATION_USD = 3 * 72;

const hhmm = (iso: string) => iso.slice(11, 16);

export function buildM1Spec(p: M1Price, opts: { globalFingerprint: string; seedCapUsdc: number; generator: string }): CountEventsSpec {
  const sTotal = p.sd;
  const seedUsdc = Math.max(10, Math.round(Math.min(opts.seedCapUsdc, 0.2 * COST_PER_GRADUATION_USD * sTotal)));
  const day = p.window.start.slice(5, 10);
  return countEventsSpec.parse({
    v: 1,
    template: "count_events",
    title: `More than ${p.line} pump.fun graduations between ${hhmm(p.window.start)} and ${hhmm(p.window.end)} UTC (${p.window.start.slice(0, 10)})?`,
    shortName: `Grads ${day} ${hhmm(p.window.start)}-${hhmm(p.window.end)}Z >${p.line}`,
    universe: {
      type: "pump_program_mints",
      programs: { pump: PUMP_PROGRAM_ID, pumpAmm: PUMP_AMM_PROGRAM_ID },
      idlCommit: PUMP_IDL_COMMIT,
      globalFingerprint: opts.globalFingerprint,
      quoteMints: p.universe.quoteMints,
      excludeMayhem: p.universe.excludeMayhem,
    },
    metric: { event: "CompletePumpAmmMigrationEvent", enumerateVia: PUMP_WITHDRAW_AUTHORITY, dedupe: "mint" },
    aggregate: "count",
    window: { start: p.window.start, end: p.window.end, slotRule: "first_slot_blockTime_gte" },
    trading: { endTs: p.window.end },
    resolve: { op: ">", line: p.line, tie: "NO", fallback: "NO", after: "end+180s" },
    pricing: {
      model: "negbin_v1",
      p0: Math.round(p.p0 * 1e4) / 1e4,
      mu: Math.round(p.mu * 100) / 100,
      var: Math.round(p.variance * 100) / 100,
      mHat: Math.round(p.mHat * 1000) / 1000,
      eWin: Math.round(p.eWin * 100) / 100,
      quartiles: p.quartiles,
      inputsHash: p.inputsHash,
    },
    seed: { usdc: seedUsdc, costToRigUsd: COST_PER_GRADUATION_USD, sTotal: Math.round(sTotal * 100) / 100 },
    createdBy: { generator: opts.generator, ai: null },
  });
}
