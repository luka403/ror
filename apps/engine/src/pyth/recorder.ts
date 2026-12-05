// Pyth recorder for the duel allowlist. Hermes now needs an API key (free trial at app.pyth.com);
// without PYTH_API_KEY the recorder stays off and duels show DexScreener prices for display only.
//
// Every sample stores the Wormhole-signed Hermes update it came from, so the M3 resolver's
// evidence can be re-verified by anyone without a Pyth key.
import { createHash } from "node:crypto";
import { sql } from "../db/client.ts";

/** Pyth price feed ids (Crypto.X/USD), checked against Hermes /v2/price_feeds on 2026-12-05. */
export const PYTH_FEEDS: Record<string, string> = {
  FARTCOIN: "58cd29ef0e714c5affc44f269b2c1899a52da4169d7acc147b9da692e6953608",
  PUMP: "7a01fca212788bba7c5bf8c9efd576a8a722f070d2c17596ff7bb609b8d5c3b9",
  BONK: "72b021217ca3fe68922a19aaf990109cb9d84e9ad004b4d2025ad6f529314419",
  WIF: "4ca4beeca86f0d164160323817a4e42b10010a724c2217c6ee41b54cd4cc61fc",
  POPCAT: "b9312a7ee50e189ef045aa3c7842e099b061bd9bdc99ac645956c3b660dc8cce",
  PENGU: "bed3097008b9b5e3c93bec20be79cb43986b85a996475589351a21e67bae9b61",
};
const SYMBOL_BY_ID = new Map(Object.entries(PYTH_FEEDS).map(([s, id]) => [id, s]));

const BASE = process.env.PYTH_HERMES_URL ?? "https://hermes.pyth.network";
const KEY = process.env.PYTH_API_KEY?.trim() || null;
export const pythEnabled = () => KEY != null;

type Parsed = { id: string; price: { price: string; conf: string; expo: number; publish_time: number }; metadata?: { slot?: number } };
type HermesUpdate = { binary: { encoding: string; data: string[] }; parsed: Parsed[] };

async function hermes(path: string): Promise<HermesUpdate | null> {
  if (!KEY) throw new Error("PYTH_API_KEY is not set");
  const ids = Object.values(PYTH_FEEDS).map((id) => `ids[]=${id}`).join("&");
  const res = await fetch(`${BASE}${path}?${ids}&encoding=base64&parsed=true&ignore_invalid_price_ids=true`, {
    headers: { Authorization: `Bearer ${KEY}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 404) return null; // no update in range (historical lookups)
  if (!res.ok) throw new Error(`Hermes ${res.status}: ${(await res.text()).slice(0, 120)}`);
  return (await res.json()) as HermesUpdate;
}

async function store(u: HermesUpdate): Promise<number> {
  // One accumulator payload covers every requested feed; keep it once, reference it by hash.
  const payload = u.binary.data.join(",");
  const hash = createHash("sha256").update(payload).digest("hex");
  await sql`insert into pyth_updates (hash, payload_b64) values (${hash}, ${payload}) on conflict do nothing`;
  let n = 0;
  for (const p of u.parsed) {
    const id = p.id.replace(/^0x/, "");
    const symbol = SYMBOL_BY_ID.get(id);
    if (!symbol) continue;
    const scale = 10 ** p.price.expo;
    const r = await sql`
      insert into pyth_samples (feed_id, symbol, publish_time, price, conf, slot, update_hash)
      values (${id}, ${symbol}, ${new Date(p.price.publish_time * 1000)}, ${Number(p.price.price) * scale}, ${Number(p.price.conf) * scale},
              ${p.metadata?.slot ?? null}, ${hash})
      on conflict do nothing`;
    n += r.count;
  }
  return n;
}

/** Latest update for every feed. Run every minute. */
export async function recordPyth(): Promise<number> {
  const u = await hermes("/v2/updates/price/latest");
  return u ? store(u) : 0;
}

/** Fill the last `hours` at `stepMin` spacing from Hermes history (for σ and reference windows). */
export async function backfillPyth(hours: number, stepMin = 5): Promise<number> {
  const now = Math.floor(Date.now() / 1000);
  let n = 0;
  for (let t = now - hours * 3600; t < now - 60; t += stepMin * 60) {
    const u = await hermes(`/v2/updates/price/${t}`);
    if (u) n += await store(u);
    await new Promise((r) => setTimeout(r, 300)); // stay well under Hermes rate limits
  }
  return n;
}
