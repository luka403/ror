// Minimal Solana JSON-RPC client with a request-rate cap and retry on 429/5xx.
// We call RPC directly (not web3.js Connection) so pacing is explicit: the public mainnet
// endpoint allows roughly 100 req / 10 s per IP and fewer for getTransaction.

export class RpcError extends Error {
  constructor(public code: number, message: string) {
    super(message);
  }
}

export class Rpc {
  private nextSlot = 0;
  private id = 0;
  /** Archival endpoint used when this one has pruned history (e.g. PublicNode keeps ~1 day). */
  archive?: Rpc;
  readonly stats = { calls: 0, retries: 0, lastRetry: "" };

  constructor(
    public readonly url: string,
    private readonly rps = Number(process.env.RPC_RPS ?? 2),
    private readonly maxRetries = 6,
  ) {}

  /** Reserve the next start time so concurrent callers are spaced 1/rps apart. */
  private async pace() {
    const now = Date.now();
    const start = Math.max(now, this.nextSlot);
    this.nextSlot = start + 1000 / this.rps;
    if (start > now) await new Promise((r) => setTimeout(r, start - now));
  }

  async call<T>(method: string, params: unknown[]): Promise<T> {
    this.stats.calls++;
    for (let attempt = 0; ; attempt++) {
      if (attempt > 0) {
        this.stats.retries++;
        this.stats.lastRetry = method;
      }
      await this.pace();
      let res: Response;
      try {
        res = await fetch(this.url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: ++this.id, method, params }),
          signal: AbortSignal.timeout(30_000),
        });
      } catch (e) {
        if (attempt >= this.maxRetries) throw e;
        await backoff(attempt);
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        if (attempt >= this.maxRetries) throw new RpcError(res.status, `${method}: HTTP ${res.status}`);
        const retryAfter = Number(res.headers.get("retry-after") ?? 0);
        await backoff(attempt, retryAfter * 1000);
        continue;
      }
      const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
      if (body.error) {
        // -32005 / -32429: node-side rate limit; retry. Everything else is a real error.
        // -32019: "Failed to query long-term storage; please try again" (archive hiccup).
        const limited =
          [-32005, -32019, -32429, 429].includes(body.error.code) || /too many requests|try again/i.test(body.error.message);
        if (limited && attempt < this.maxRetries) {
          await backoff(attempt);
          continue;
        }
        throw new RpcError(body.error.code, `${method}: ${body.error.message}`);
      }
      return body.result as T;
    }
  }
}

/**
 * Mainnet read client from env: MAINNET_RPC_URL (fast, possibly pruned) with
 * MAINNET_ARCHIVE_RPC_URL as fallback for old data. Defaults: PublicNode + Solana public.
 */
export function mainnetRpc(): Rpc {
  const primary = new Rpc(process.env.MAINNET_RPC_URL ?? "https://solana-rpc.publicnode.com", Number(process.env.RPC_RPS ?? 5));
  const archiveUrl = process.env.MAINNET_ARCHIVE_RPC_URL ?? "https://api.mainnet-beta.solana.com";
  if (archiveUrl && archiveUrl !== primary.url) primary.archive = new Rpc(archiveUrl, Number(process.env.ARCHIVE_RPC_RPS ?? 2));
  return primary;
}

function backoff(attempt: number, minMs = 0) {
  const ms = Math.max(minMs, Math.min(30_000, 500 * 2 ** attempt)) + Math.random() * 250;
  return new Promise((r) => setTimeout(r, ms));
}

/** Run `fn` over `items` with at most `n` in flight. Results keep input order. */
export async function mapLimit<T, R>(items: T[], n: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!, i);
      }
    }),
  );
  return out;
}

// --- RPC result shapes we use (json encoding). Mainnet now has v1 txs (Dec 2026); their JSON
// shape matches legacy/v0 for the fields below, so request maxSupportedTransactionVersion 1. ---

export type SignatureInfo = {
  signature: string;
  slot: number;
  blockTime: number | null;
  err: unknown | null;
};

export type CompiledIx = { programIdIndex: number; accounts: number[]; data: string; stackHeight?: number | null };

export type TxJson = {
  slot: number;
  blockTime: number | null;
  transaction: {
    signatures: string[];
    message: { accountKeys: string[]; instructions: CompiledIx[] };
  };
  meta: {
    err: unknown | null;
    fee: number;
    logMessages?: string[] | null;
    innerInstructions?: { index: number; instructions: CompiledIx[] }[] | null;
    loadedAddresses?: { writable: string[]; readonly: string[] } | null;
    computeUnitsConsumed?: number;
  } | null;
};
