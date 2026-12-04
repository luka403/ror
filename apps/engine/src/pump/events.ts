// Decoders for the Anchor events we need, read from inner instructions (emit_cpi! self-CPIs).
//
// Why inner instructions and not logs: migration tx logs are sometimes truncated
// ("Log truncated"), which silently drops `Program data:` lines. The self-CPI carrying the
// event is always in meta.innerInstructions.
//
// Layouts come from the IDLs pinned at pump-fun/pump-public-docs@e244b35. Each decoder reads
// only a fixed prefix of the struct, so fields appended by future program upgrades don't break it.
import bs58 from "bs58";
import { ANCHOR_EVENT_IX_TAG, PUMP_AMM_PROGRAM_ID, PUMP_PROGRAM_ID } from "@ror/shared";
import type { TxJson } from "../rpc.ts";

const DISC = {
  completePumpAmmMigration: [189, 233, 93, 185, 92, 148, 234, 148],
  createPool: [177, 49, 12, 210, 160, 118, 167, 116],
  buy: [103, 244, 82, 31, 44, 245, 119, 119],
  sell: [62, 47, 55, 10, 165, 3, 220, 42],
} as const;

class Reader {
  private view: DataView;
  constructor(private buf: Uint8Array, public off = 0) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  u8() { return this.view.getUint8(this.off++); }
  bool() { return this.u8() !== 0; }
  u16() { const v = this.view.getUint16(this.off, true); this.off += 2; return v; }
  u64() { const v = this.view.getBigUint64(this.off, true); this.off += 8; return v; }
  i64() { const v = this.view.getBigInt64(this.off, true); this.off += 8; return v; }
  pubkey() { const v = bs58.encode(this.buf.subarray(this.off, this.off + 32)); this.off += 32; return v; }
}

export type MigrationEvent = {
  user: string;
  mint: string;
  mintAmount: bigint;
  /** Amount of quote_mint (lamports for SOL) moved into the pool. */
  solAmount: bigint;
  poolMigrationFee: bigint;
  bondingCurve: string;
  timestamp: number;
  pool: string;
  quoteMint: string;
};

export type CreatePoolEvent = {
  timestamp: number;
  index: number;
  creator: string;
  baseMint: string;
  quoteMint: string;
  baseMintDecimals: number;
  quoteMintDecimals: number;
  baseAmountIn: bigint;
  quoteAmountIn: bigint;
  poolBaseAmount: bigint;
  poolQuoteAmount: bigint;
  pool: string;
};

export type SwapEvent = {
  side: "buy" | "sell";
  timestamp: number;
  /** base out (buy) or base in (sell) */
  baseAmount: bigint;
  /** quote_amount_in (buy) or quote_amount_out (sell), as emitted; fee fields are skipped */
  quoteAmount: bigint;
  poolBaseReserves: bigint;
  poolQuoteReserves: bigint;
  pool: string;
  user: string;
};

function decodeMigration(r: Reader): MigrationEvent {
  return {
    user: r.pubkey(),
    mint: r.pubkey(),
    mintAmount: r.u64(),
    solAmount: r.u64(),
    poolMigrationFee: r.u64(),
    bondingCurve: r.pubkey(),
    timestamp: Number(r.i64()),
    pool: r.pubkey(),
    quoteMint: r.pubkey(),
  };
}

function decodeCreatePool(r: Reader): CreatePoolEvent {
  const timestamp = Number(r.i64());
  const index = r.u16();
  const creator = r.pubkey();
  const baseMint = r.pubkey();
  const quoteMint = r.pubkey();
  const baseMintDecimals = r.u8();
  const quoteMintDecimals = r.u8();
  const baseAmountIn = r.u64();
  const quoteAmountIn = r.u64();
  const poolBaseAmount = r.u64();
  const poolQuoteAmount = r.u64();
  r.u64(); // minimum_liquidity
  r.u64(); // initial_liquidity
  r.u64(); // lp_token_amount_out
  r.u8(); // pool_bump
  const pool = r.pubkey();
  return { timestamp, index, creator, baseMint, quoteMint, baseMintDecimals, quoteMintDecimals, baseAmountIn, quoteAmountIn, poolBaseAmount, poolQuoteAmount, pool };
}

function decodeSwap(r: Reader, side: "buy" | "sell"): SwapEvent {
  const timestamp = Number(r.i64());
  const baseAmount = r.u64(); // base_amount_out | base_amount_in
  r.u64(); // max_quote_amount_in | min_quote_amount_out
  r.u64(); // user_base_token_reserves
  r.u64(); // user_quote_token_reserves
  const poolBaseReserves = r.u64();
  const poolQuoteReserves = r.u64();
  const quoteAmount = r.u64(); // quote_amount_in | quote_amount_out
  for (let i = 0; i < 6; i++) r.u64(); // fee fields, quote_amount_in_with_lp_fee/out_without_lp_fee, user_quote_amount
  const pool = r.pubkey();
  const user = r.pubkey();
  return { side, timestamp, baseAmount, quoteAmount, poolBaseReserves, poolQuoteReserves, pool, user };
}

function matches(data: Uint8Array, disc: readonly number[]) {
  for (let i = 0; i < 8; i++) if (data[i] !== ANCHOR_EVENT_IX_TAG[i]) return false;
  for (let i = 0; i < 8; i++) if (data[8 + i] !== disc[i]) return false;
  return true;
}

export type DecodedEvents = {
  migrations: MigrationEvent[];
  createPools: CreatePoolEvent[];
  swaps: SwapEvent[];
  /** Number of inner instructions in the tx (0 => the no-op "already migrated" path). */
  innerIxCount: number;
};

/** Full account key list for a (possibly v0) tx: static keys, then loaded writable, then loaded readonly. */
export function accountKeys(tx: TxJson): string[] {
  const la = tx.meta?.loadedAddresses;
  return [...tx.transaction.message.accountKeys, ...(la?.writable ?? []), ...(la?.readonly ?? [])];
}

export function decodeTxEvents(tx: TxJson): DecodedEvents {
  const keys = accountKeys(tx);
  const out: DecodedEvents = { migrations: [], createPools: [], swaps: [], innerIxCount: 0 };
  for (const group of tx.meta?.innerInstructions ?? []) {
    for (const ix of group.instructions) {
      out.innerIxCount++;
      const program = keys[ix.programIdIndex];
      if (program !== PUMP_PROGRAM_ID && program !== PUMP_AMM_PROGRAM_ID) continue;
      const data = bs58.decode(ix.data);
      if (data.length < 16) continue;
      const r = new Reader(data, 16);
      if (program === PUMP_PROGRAM_ID && matches(data, DISC.completePumpAmmMigration)) out.migrations.push(decodeMigration(r));
      else if (program === PUMP_AMM_PROGRAM_ID && matches(data, DISC.createPool)) out.createPools.push(decodeCreatePool(r));
      else if (program === PUMP_AMM_PROGRAM_ID && matches(data, DISC.buy)) out.swaps.push(decodeSwap(r, "buy"));
      else if (program === PUMP_AMM_PROGRAM_ID && matches(data, DISC.sell)) out.swaps.push(decodeSwap(r, "sell"));
    }
  }
  return out;
}

/** pump BondingCurve account prefix: creator + mayhem flag + quote mint (for the M1 universe filter and M2 dedupe). */
export type BondingCurveInfo = { complete: boolean; creator: string; isMayhem: boolean; quoteMint: string };

export function decodeBondingCurve(data: Uint8Array): BondingCurveInfo | null {
  if (data.length < 115) return null;
  const r = new Reader(data, 8); // skip account discriminator
  r.u64(); r.u64(); r.u64(); r.u64(); r.u64(); // virtual/real reserves, supply
  const complete = r.bool();
  const creator = r.pubkey();
  const isMayhem = r.bool();
  r.bool(); // is_cashback_coin
  const quoteMint = r.pubkey();
  return { complete, creator, isMayhem, quoteMint };
}
