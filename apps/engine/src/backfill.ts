// Graduation indexer: backfill N days of withdraw_authority history, then (optionally) follow the tip.
//
//   pnpm backfill --days 7            one-shot backfill
//   pnpm backfill --days 7 --follow   backfill + keep following new graduations (run 24/7)
//
// Order of work: newest unfetched signatures first, so recent days become usable early and the
// tip never waits behind the historical backlog. Restart-safe: progress lives in wa_signatures.
import { PUMP_WITHDRAW_AUTHORITY } from "@ror/shared";
import { mainnetRpc, type SignatureInfo } from "./rpc.ts";
import { sql } from "./db/client.ts";
import { classifySignatures, fetchBondingCurves, signaturesInRange, type ClassifiedTx } from "./pump/graduations.ts";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}
const DAYS = Number(arg("days") ?? 7);
const FOLLOW = process.argv.includes("--follow");
const BATCH = 40;
const TIP_EVERY_MS = 30_000;

const rpc = mainnetRpc();
const log = (...a: unknown[]) => console.log(`[${new Date().toISOString()}]`, ...a);

async function storeSignatures(sigs: SignatureInfo[]) {
  if (sigs.length === 0) return 0;
  const rows = sigs.map((s) => ({
    signature: s.signature,
    slot: s.slot,
    block_time: s.blockTime == null ? null : new Date(s.blockTime * 1000),
    failed: s.err != null,
    kind: s.err != null ? "failed" : null,
    fetched_at: null,
  }));
  let inserted = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const res = await sql`insert into wa_signatures ${sql(rows.slice(i, i + 500))} on conflict (signature) do nothing`;
    inserted += res.count;
  }
  return inserted;
}

async function storeClassified(items: ClassifiedTx[]) {
  for (const c of items) {
    for (const g of c.graduations) {
      // Dedupe by mint: keep the earliest migration (lowest slot, then signature).
      await sql`
        insert into graduations (mint, signature, slot, block_time, event_ts, pool, quote_mint, bonding_curve, migrator,
                                 mint_amount, quote_amount, pool_migration_fee, pool_base_amount, pool_quote_amount)
        values (${g.mint}, ${g.signature}, ${g.slot}, ${new Date(g.blockTime * 1000)}, ${new Date(g.timestamp * 1000)},
                ${g.pool}, ${g.quoteMint}, ${g.bondingCurve}, ${g.user}, ${g.mintAmount.toString()}, ${g.solAmount.toString()},
                ${g.poolMigrationFee.toString()}, ${g.createPool?.poolBaseAmount.toString() ?? null},
                ${g.createPool?.poolQuoteAmount.toString() ?? null})
        on conflict (mint) do update set
          signature = excluded.signature, slot = excluded.slot, block_time = excluded.block_time, event_ts = excluded.event_ts,
          pool = excluded.pool, quote_mint = excluded.quote_mint, migrator = excluded.migrator,
          mint_amount = excluded.mint_amount, quote_amount = excluded.quote_amount,
          pool_base_amount = excluded.pool_base_amount, pool_quote_amount = excluded.pool_quote_amount
        where (excluded.slot, excluded.signature) < (graduations.slot, graduations.signature)`;
    }
    await sql`update wa_signatures set kind = ${c.kind}, fetched_at = now() where signature = ${c.signature}`;
  }
}

async function enrich() {
  const rows = await sql<{ mint: string; bonding_curve: string }[]>`
    select mint, bonding_curve from graduations where enriched_at is null order by block_time desc limit 500`;
  if (rows.length === 0) return 0;
  const curves = await fetchBondingCurves(rpc, rows.map((r) => r.bonding_curve));
  for (const r of rows) {
    const bc = curves.get(r.bonding_curve);
    await sql`update graduations set creator = ${bc?.creator ?? null}, is_mayhem = ${bc?.isMayhem ?? null}, enriched_at = now()
              where mint = ${r.mint}`;
  }
  return rows.length;
}

/** Pull signatures newer than the newest one we have (getSignaturesForAddress `until`). */
async function ingestTip() {
  const [newest] = await sql<{ signature: string }[]>`select signature from wa_signatures order by slot desc, signature desc limit 1`;
  const fresh: SignatureInfo[] = [];
  let before: string | undefined;
  for (;;) {
    const page = await rpc.call<SignatureInfo[]>("getSignaturesForAddress", [
      PUMP_WITHDRAW_AUTHORITY,
      { limit: 1000, commitment: "finalized", ...(newest ? { until: newest.signature } : {}), ...(before ? { before } : {}) },
    ]);
    fresh.push(...page);
    if (page.length < 1000 || !newest) break;
    before = page[page.length - 1]!.signature;
  }
  const n = await storeSignatures(fresh);
  // Finalized history is complete up to (roughly) the moment we polled; record it.
  await sql`insert into indexer_state (key, value, updated_at) values ('tip_polled_at', ${sql.json(new Date().toISOString())}, now())
            on conflict (key) do update set value = excluded.value, updated_at = now()`;
  return n;
}

async function processBacklog(maxBatches = Infinity) {
  let processed = 0;
  for (let b = 0; b < maxBatches; b++) {
    const pending = await sql<{ signature: string; slot: string; block_time: Date | null }[]>`
      select signature, slot, block_time from wa_signatures where kind is null order by slot desc limit ${BATCH}`;
    if (pending.length === 0) break;
    const sigs: SignatureInfo[] = pending.map((p) => ({
      signature: p.signature,
      slot: Number(p.slot),
      blockTime: p.block_time ? Math.floor(p.block_time.getTime() / 1000) : null,
      err: null,
    }));
    try {
      await storeClassified(await classifySignatures(rpc, sigs, 4));
    } catch (e) {
      log(`batch failed, will retry: ${(e as Error).message.slice(0, 160)}`);
      await new Promise((r) => setTimeout(r, 5000));
    }
    processed += pending.length;
  }
  return processed;
}

async function progress() {
  const [p] = await sql<{ total: string; pending: string; grads: string; oldest: Date | null }[]>`
    select (select count(*) from wa_signatures) total,
           (select count(*) from wa_signatures where kind is null) pending,
           (select count(*) from graduations) grads,
           (select min(block_time) from wa_signatures where kind is not null and kind <> 'failed') oldest`;
  const st = (r?: typeof rpc) => (r ? `${r.stats.calls}c/${r.stats.retries}r(${r.stats.lastRetry})` : "-");
  log(`signatures=${p!.total} pending=${p!.pending} graduations=${p!.grads} processed-back-to=${p!.oldest?.toISOString() ?? "-"} rpc=${st(rpc)} archive=${st(rpc.archive)}`);
}

async function main() {
  const now = Math.floor(Date.now() / 1000);
  const fromSec = now - DAYS * 86_400;
  log(`backfill ${DAYS}d of withdraw_authority history${FOLLOW ? " + follow" : ""}`);
  // Resume: the tip is covered by ingestTip(); only page backwards from the oldest signature we have.
  const [oldest] = await sql<{ signature: string; block_time: Date }[]>`
    select signature, block_time from wa_signatures where block_time is not null order by slot asc limit 1`;
  if (!oldest || oldest.block_time.getTime() / 1000 > fromSec + 600) {
    const sigs = await signaturesInRange(rpc, fromSec, now + 3600, {
      before: oldest?.signature,
      onPage: (n, t) => log(`  paged ${n} signatures, oldest ${t ? new Date(t * 1000).toISOString() : "?"}`),
    });
    log(`stored ${await storeSignatures(sigs)} new signatures`);
  }
  if (oldest) log(`tip: +${await ingestTip()} signatures since last run`);

  let lastTip = 0;
  for (;;) {
    if (FOLLOW && Date.now() - lastTip > TIP_EVERY_MS) {
      try {
        const n = await ingestTip();
        if (n) log(`tip: +${n} signatures`);
      } catch (e) {
        log(`tip failed: ${(e as Error).message.slice(0, 160)}`);
      }
      lastTip = Date.now();
    }
    const processed = await processBacklog(FOLLOW ? 5 : 10);
    try {
      await enrich();
    } catch (e) {
      log(`enrich failed: ${(e as Error).message.slice(0, 160)}`);
    }
    if (processed) await progress();
    if (processed === 0) {
      if (!FOLLOW) break;
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
  await progress();
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
