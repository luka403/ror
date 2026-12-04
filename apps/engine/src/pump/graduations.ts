// Graduation enumeration via pump Global.withdraw_authority (PLAN §4, M1).
//
// Every migrate / migrate_v2 tx references withdraw_authority, so its signature history is a
// complete list of graduation attempts. Per tx:
//   failed            -> err != null
//   migration         -> has CompletePumpAmmMigrationEvent in inner instructions
//   noop              -> succeeded with zero inner instructions ("Bonding curve already migrated")
//   other             -> succeeded, has inner ixs, no migration event (should be rare; investigate)
// Graduations are deduped by mint: the earliest migration tx for a mint wins.
import { PUMP_PROGRAM_ID, PUMP_WITHDRAW_AUTHORITY } from "@ror/shared";
import { mapLimit, type Rpc, type SignatureInfo, type TxJson } from "../rpc.ts";
import { accountKeys, decodeBondingCurve, decodeTxEvents, type BondingCurveInfo, type CreatePoolEvent, type MigrationEvent } from "./events.ts";

// unrelated: the withdraw authority is only referenced as an account (e.g. a PumpSwap buy that
// passes it through) and the pump program is never invoked, top-level or via CPI.
export type TxKind = "migration" | "noop" | "failed" | "unrelated" | "other";

export type Graduation = MigrationEvent & {
  signature: string;
  slot: number;
  blockTime: number;
  createPool: CreatePoolEvent | null;
};

export type ClassifiedTx = { signature: string; slot: number; blockTime: number | null; kind: TxKind; graduations: Graduation[] };

/**
 * Signatures for `address`, newest first, with blockTime in [fromSec, toSec).
 * Pages backwards from `before` (or the tip) until it passes fromSec.
 */
export async function signaturesInRange(
  rpc: Rpc,
  fromSec: number,
  toSec: number,
  opts: { address?: string; before?: string; onPage?: (n: number, oldest: number | null) => void } = {},
): Promise<SignatureInfo[]> {
  const address = opts.address ?? PUMP_WITHDRAW_AUTHORITY;
  // Pruned nodes keep ~1 day of signatures; go to the archive for anything older.
  if (rpc.archive && Date.now() / 1000 - fromSec > 20 * 3600) rpc = rpc.archive;
  const out: SignatureInfo[] = [];
  let before = opts.before;
  for (;;) {
    const page = await rpc.call<SignatureInfo[]>("getSignaturesForAddress", [
      address,
      { limit: 1000, commitment: "finalized", ...(before ? { before } : {}) },
    ]);
    if (page.length === 0) break;
    for (const s of page) if (s.blockTime != null && s.blockTime >= fromSec && s.blockTime < toSec) out.push(s);
    const oldest = page[page.length - 1]!;
    opts.onPage?.(out.length, oldest.blockTime);
    if (oldest.blockTime != null && oldest.blockTime < fromSec) break;
    before = oldest.signature;
  }
  return out;
}

export async function fetchTx(rpc: Rpc, signature: string): Promise<TxJson | null> {
  const params = [signature, { encoding: "json", maxSupportedTransactionVersion: 1, commitment: "finalized" }];
  const tx = await rpc.call<TxJson | null>("getTransaction", params);
  // null = pruned on a non-archival node; retry on the archive endpoint.
  if (tx === null && rpc.archive) return rpc.archive.call<TxJson | null>("getTransaction", params);
  return tx;
}

export function classifyTx(signature: string, tx: TxJson): ClassifiedTx {
  const blockTime = tx.blockTime;
  if (tx.meta?.err) return { signature, slot: tx.slot, blockTime, kind: "failed", graduations: [] };
  const ev = decodeTxEvents(tx);
  if (ev.migrations.length > 0) {
    const graduations = ev.migrations.map((m) => ({
      ...m,
      signature,
      slot: tx.slot,
      blockTime: blockTime ?? m.timestamp,
      createPool: ev.createPools.find((c) => c.baseMint === m.mint) ?? null,
    }));
    return { signature, slot: tx.slot, blockTime, kind: "migration", graduations };
  }
  // No migration event. A no-op migrate ("Bonding curve already migrated") does no CPIs of its own.
  // Pump can be invoked top-level or via CPI (sniper programs bundle migrate + a PumpSwap buy), so
  // for every pump invocation check whether it had children; other ixs in the tx may have plenty.
  // Top-level pump ix i has children iff innerInstructions[index=i] contains a stackHeight-2 ix
  // (or any ix, for RPCs that omit stackHeight); an inner pump ix at height h has children iff the
  // next inner ix in its group has height > h.
  const keys = accountKeys(tx);
  const isPump = (ix: { programIdIndex: number }) => keys[ix.programIdIndex] === PUMP_PROGRAM_ID;
  const groups = tx.meta?.innerInstructions ?? [];
  let invocations = 0;
  let withChildren = 0;
  tx.transaction.message.instructions.forEach((ix, i) => {
    if (!isPump(ix)) return;
    invocations++;
    if ((groups.find((g) => g.index === i)?.instructions.length ?? 0) > 0) withChildren++;
  });
  for (const g of groups)
    g.instructions.forEach((ix, j) => {
      if (!isPump(ix)) return;
      invocations++;
      const h = ix.stackHeight;
      const next = g.instructions[j + 1];
      if (h == null) withChildren++; // can't tell without stackHeight: stay conservative
      else if (next && (next.stackHeight ?? 0) > h) withChildren++;
    });
  // Pump did real work but emitted no migration event. Only suspicious if that work was a migrate
  // instruction (decoder drift would hide a graduation); buys/sells on the curve that merely pass the
  // withdraw authority as an account are unrelated.
  const kind: TxKind =
    invocations === 0 ? "unrelated" : withChildren === 0 ? "noop" : pumpRanMigrate(tx.meta?.logMessages ?? []) ? "other" : "unrelated";
  return { signature, slot: tx.slot, blockTime, kind, graduations: [] };
}

/** Fetch + classify a batch of successful signatures. Failed ones are classified without a fetch. */
export async function classifySignatures(
  rpc: Rpc,
  sigs: SignatureInfo[],
  concurrency = 4,
  onProgress?: (done: number) => void,
): Promise<ClassifiedTx[]> {
  let done = 0;
  return mapLimit(sigs, concurrency, async (s) => {
    let result: ClassifiedTx;
    if (s.err) result = { signature: s.signature, slot: s.slot, blockTime: s.blockTime, kind: "failed", graduations: [] };
    else {
      const tx = await fetchTx(rpc, s.signature);
      if (!tx) throw new Error(`getTransaction returned null for ${s.signature}`);
      result = classifyTx(s.signature, tx);
    }
    if (++done % 50 === 0) onProgress?.(done);
    return result;
  });
}

/** Dedupe by mint, keeping the earliest (slot, then signature) migration. */
export function dedupeByMint(classified: ClassifiedTx[]): Graduation[] {
  const byMint = new Map<string, Graduation>();
  for (const c of classified) {
    for (const g of c.graduations) {
      const prev = byMint.get(g.mint);
      if (!prev || g.slot < prev.slot || (g.slot === prev.slot && g.signature < prev.signature)) byMint.set(g.mint, g);
    }
  }
  return [...byMint.values()].sort((a, b) => a.slot - b.slot);
}

/** Creator + mayhem flag from the (still existing) bonding-curve accounts, 100 per call. */
export async function fetchBondingCurves(rpc: Rpc, curves: string[]): Promise<Map<string, BondingCurveInfo | null>> {
  // PublicNode caps getMultipleAccounts at 10 keys; the archive endpoint allows 100.
  rpc = rpc.archive ?? rpc;
  const out = new Map<string, BondingCurveInfo | null>();
  for (let i = 0; i < curves.length; i += 100) {
    const chunk = curves.slice(i, i + 100);
    const res = await rpc.call<{ value: ({ data: [string, string] } | null)[] }>("getMultipleAccounts", [
      chunk,
      { encoding: "base64", commitment: "finalized" },
    ]);
    res.value.forEach((acc, j) => {
      out.set(chunk[j]!, acc ? decodeBondingCurve(Buffer.from(acc.data[0], "base64")) : null);
    });
  }
  return out;
}

/** True if the logs show pump executing a Migrate* instruction (tracks the invoke stack from logs). */
export function pumpRanMigrate(logs: string[]): boolean {
  const stack: string[] = [];
  for (const line of logs) {
    const inv = /^Program (\w+) invoke \[\d+\]$/.exec(line);
    if (inv) { stack.push(inv[1]!); continue; }
    if (/^Program \w+ (success|failed)/.test(line)) { stack.pop(); continue; }
    if (stack.at(-1) === PUMP_PROGRAM_ID && /^Program log: Instruction: Migrate/.test(line)) return true;
  }
  return false;
}
