// Graduation counts from the indexed DB, filtered by an M1 universe.
import { NATIVE_SOL_QUOTE, PUMP_TOKEN_MINT, USDC_MAINNET_MINT, WSOL_MINT } from "@ror/shared";
import { sql } from "../db/client.ts";

export type QuoteLabel = "SOL" | "USDC" | "PUMP" | "OTHER";
export type M1Universe = { quoteMints: QuoteLabel[]; excludeMayhem: boolean };

export const UNIVERSES: Record<string, M1Universe> = {
  all: { quoteMints: ["SOL", "USDC", "PUMP", "OTHER"], excludeMayhem: false },
  sol_usdc: { quoteMints: ["SOL", "USDC"], excludeMayhem: false },
  no_mayhem: { quoteMints: ["SOL", "USDC", "PUMP", "OTHER"], excludeMayhem: true },
  sol_usdc_no_mayhem: { quoteMints: ["SOL", "USDC"], excludeMayhem: true },
};

const quoteLabelSql = sql`
  case when quote_mint in (${NATIVE_SOL_QUOTE}, ${WSOL_MINT}) then 'SOL'
       when quote_mint = ${USDC_MAINNET_MINT} then 'USDC'
       when quote_mint = ${PUMP_TOKEN_MINT} then 'PUMP'
       else 'OTHER' end`;

export function universeFilter(u: M1Universe) {
  return sql`${quoteLabelSql} = any(${u.quoteMints}) ${u.excludeMayhem ? sql`and is_mayhem = false` : sql``}`;
}

/** Count per UTC hour (key = hour start ms) for block_time in [from, to). */
export async function hourlyCounts(from: Date, to: Date, u: M1Universe): Promise<Map<number, number>> {
  const rows = await sql<{ hour: Date; n: string }[]>`
    select date_trunc('hour', block_time) as hour, count(*) as n
    from graduations
    where block_time >= ${from} and block_time < ${to} and ${universeFilter(u)}
    group by 1`;
  return new Map(rows.map((r) => [r.hour.getTime(), Number(r.n)]));
}

export async function windowCount(from: Date, to: Date, u: M1Universe): Promise<number> {
  const [r] = await sql<{ n: string }[]>`
    select count(*) as n from graduations where block_time >= ${from} and block_time < ${to} and ${universeFilter(u)}`;
  return Number(r!.n);
}

/**
 * Time range over which the DB is complete: every withdraw_authority signature in it has been
 * fetched and classified. Work runs newest-first, so it is (newest pending, tip].
 */
export async function coverage(): Promise<{ from: Date | null; to: Date | null; pending: number }> {
  const [r] = await sql<{ min_t: Date | null; max_t: Date | null; oldest_pending: Date | null; newest_pending: Date | null; pending: string }[]>`
    select min(block_time) min_t, max(block_time) max_t,
           min(block_time) filter (where kind is null) oldest_pending,
           max(block_time) filter (where kind is null) newest_pending,
           count(*) filter (where kind is null) pending
    from wa_signatures`;
  // Complete up to the last successful tip poll (minus ~30 s for finalization), even in quiet periods.
  const [tip] = await sql<{ updated_at: Date }[]>`select updated_at from indexer_state where key = 'tip_polled_at'`;
  const polled = tip ? new Date(tip.updated_at.getTime() - 30_000) : null;
  let from = r!.min_t;
  let to = polled && (!r!.max_t || polled > r!.max_t) ? polled : r!.max_t;
  // Unclassified signatures leave a hole. Backfill leaves it at the old end, a network outage in
  // follow mode leaves it at the new end; keep whichever complete side is longer.
  if (r!.oldest_pending && r!.newest_pending && from && to) {
    const after = to.getTime() - r!.newest_pending.getTime();
    const before = r!.oldest_pending.getTime() - from.getTime();
    if (after >= before) from = r!.newest_pending;
    else to = r!.oldest_pending;
  }
  return { from, to, pending: Number(r!.pending) };
}
