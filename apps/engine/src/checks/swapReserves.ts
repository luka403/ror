// Check: are PumpSwap Buy/Sell event pool_*_token_reserves pre- or post-trade?
// Compare with the pool vaults' pre/post token balances in the same tx.
import { Rpc, type SignatureInfo, type TxJson } from "../rpc.ts";
import { decodeTxEvents } from "../pump/events.ts";
import { fetchTx } from "../pump/graduations.ts";

type Bal = { accountIndex: number; mint: string; owner?: string; uiTokenAmount: { amount: string } };
const rpc = new Rpc(process.env.MAINNET_RPC_URL ?? "https://api.mainnet-beta.solana.com", 1);
const pool = process.argv[2]!;
const sigs = (await rpc.call<SignatureInfo[]>("getSignaturesForAddress", [pool, { limit: 12 }])).filter((s) => !s.err);
let checked = 0;
for (const s of sigs) {
  const tx = (await fetchTx(rpc, s.signature)) as (TxJson & { meta: { preTokenBalances: Bal[]; postTokenBalances: Bal[] } }) | null;
  if (!tx) continue;
  const ev = decodeTxEvents(tx).swaps.filter((w) => w.pool === pool);
  if (ev.length !== 1) continue; // keep it simple: exactly one swap on this pool
  const w = ev[0]!;
  const vault = (list: Bal[]) => list.filter((b) => b.owner === pool).map((b) => ({ mint: b.mint.slice(0, 6), amount: BigInt(b.uiTokenAmount.amount) }));
  const pre = vault(tx.meta.preTokenBalances);
  const post = vault(tx.meta.postTokenBalances);
  const match = (list: { amount: bigint }[], v: bigint) => list.some((x) => x.amount === v);
  console.log(
    `${w.side.padEnd(4)} base=${w.baseAmount} quote=${w.quoteAmount} | ev.baseRes=${w.poolBaseReserves} ev.quoteRes=${w.poolQuoteReserves}`,
    `| base matches pre:${match(pre, w.poolBaseReserves)} post:${match(post, w.poolBaseReserves)}`,
    `| quote matches pre:${match(pre, w.poolQuoteReserves)} post:${match(post, w.poolQuoteReserves)}`,
  );
  if (++checked >= 5) break;
}
console.log("pre:", "see above");
