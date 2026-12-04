// M1 resolution: evaluate a count_events spec two independent ways and build the evidence.
//
//   path A ("db"):     the live indexer's graduations table
//   path B ("replay"): a fresh public-RPC replay of withdraw_authority for the window
//
// Resolution is final on pm-AMM (no void), so the resolver signs only if A == B (PLAN §3.5).
// Path B alone is what `verify` runs: anyone can reproduce the count from public RPC.
import { canonicalJson, quoteLabel, sha256Hex, type CountEventsSpec } from "@ror/shared";
import { Rpc } from "../rpc.ts";
import { classifySignatures, dedupeByMint, fetchBondingCurves, signaturesInRange } from "../pump/graduations.ts";
import { windowCount, type QuoteLabel } from "./counts.ts";

export type EvidenceItem = { slot: number; signature: string; mint: string; quote: string; mayhem: boolean | null };

export type M1Evidence = {
  v: 1;
  template: "count_events";
  specHash: string;
  window: { start: string; end: string };
  enumerateVia: string;
  idlCommit: string;
  resolver: string;
  signaturesScanned: number;
  txKinds: Record<string, number>;
  counted: EvidenceItem[];
  excluded: (EvidenceItem & { reason: string })[];
  count: number;
  rule: { op: string; line: number };
  outcome: "YES" | "NO";
};

export async function replayM1(spec: CountEventsSpec, specHash: string, rpc: Rpc, resolver = process.env.GIT_SHA ?? "dev") {
  const from = Math.floor(Date.parse(spec.window.start) / 1000);
  const to = Math.floor(Date.parse(spec.window.end) / 1000);
  const sigs = await signaturesInRange(rpc, from, to, { address: spec.metric.enumerateVia });
  const classified = await classifySignatures(rpc, sigs, 4);
  const txKinds: Record<string, number> = {};
  for (const c of classified) txKinds[c.kind] = (txKinds[c.kind] ?? 0) + 1;
  if (txKinds.other) {
    // An unexplained tx shape touching withdraw_authority: do not guess, hold for review.
    throw new Error(`replay found ${txKinds.other} unclassified tx(s); refusing to resolve automatically`);
  }
  const grads = dedupeByMint(classified);
  const curves = await fetchBondingCurves(rpc, grads.map((g) => g.bondingCurve));

  const counted: EvidenceItem[] = [];
  const excluded: M1Evidence["excluded"] = [];
  for (const g of grads) {
    const bc = curves.get(g.bondingCurve);
    const item: EvidenceItem = { slot: g.slot, signature: g.signature, mint: g.mint, quote: quoteLabel(g.quoteMint), mayhem: bc?.isMayhem ?? null };
    if (!spec.universe.quoteMints.includes(item.quote as QuoteLabel)) excluded.push({ ...item, reason: "quote_mint" });
    else if (spec.universe.excludeMayhem && item.mayhem !== false) excluded.push({ ...item, reason: item.mayhem ? "mayhem" : "curve_unreadable" });
    else counted.push(item);
  }
  const sortKey = (a: EvidenceItem, b: EvidenceItem) => a.slot - b.slot || (a.signature < b.signature ? -1 : 1);
  counted.sort(sortKey);
  excluded.sort(sortKey);

  const count = counted.length;
  const { op, line, tie } = spec.resolve;
  const yes = op === ">" ? count > line : count >= line;
  const outcome: "YES" | "NO" = count === line ? tie : yes ? "YES" : "NO";
  const evidence: M1Evidence = {
    v: 1,
    template: "count_events",
    specHash,
    window: { start: spec.window.start, end: spec.window.end },
    enumerateVia: spec.metric.enumerateVia,
    idlCommit: spec.universe.idlCommit,
    resolver,
    signaturesScanned: sigs.length,
    txKinds,
    counted,
    excluded,
    count,
    rule: { op, line },
    outcome,
  };
  return { evidence, evidenceHash: sha256Hex(canonicalJson(evidence)) };
}

export async function dbCountM1(spec: CountEventsSpec) {
  return windowCount(new Date(spec.window.start), new Date(spec.window.end), {
    quoteMints: spec.universe.quoteMints as QuoteLabel[],
    excludeMayhem: spec.universe.excludeMayhem,
  });
}
