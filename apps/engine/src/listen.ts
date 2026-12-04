// PumpPortal free-feed listener: new pump.fun tokens + migrations -> Postgres, 24/7.
//
// Role: (a) a second, independent source to cross-check the on-chain graduation count,
// (b) token metadata (name/symbol/creator) for the UI and the M2 cohort builder.
// It is NOT the source of truth for resolution: the on-chain withdraw_authority index is.
//
// Reconnects with backoff; every connection is a row in listener_sessions so coverage gaps
// are visible when we compare counts.
import { sql } from "./db/client.ts";

const URL_ = "wss://pumpportal.fun/api/data";
const SOURCE = "pumpportal";
/** If no message arrives for this long, assume the socket is dead and reconnect. */
const IDLE_MS = 90_000;

type CreateMsg = {
  signature: string;
  mint: string;
  traderPublicKey?: string;
  txType: "create";
  initialBuy?: number;
  solAmount?: number;
  bondingCurveKey?: string;
  marketCapSol?: number;
  name?: string;
  symbol?: string;
  uri?: string;
  is_mayhem_mode?: boolean;
  pool?: string;
};
type MigrateMsg = { signature: string; mint: string; txType: "migrate"; pool?: string };

let stats = { creates: 0, migrations: 0, other: 0 };

async function handle(msg: Record<string, unknown>, sessionId: number) {
  const now = new Date();
  if (msg.txType === "create" && typeof msg.mint === "string") {
    const m = msg as unknown as CreateMsg;
    stats.creates++;
    await sql`
      insert into pp_creates (mint, signature, received_at, creator, name, symbol, uri, pool, is_mayhem,
                              initial_buy, sol_amount, market_cap_sol, bonding_curve, raw)
      values (${m.mint}, ${m.signature}, ${now}, ${m.traderPublicKey ?? null}, ${m.name ?? null}, ${m.symbol ?? null},
              ${m.uri ?? null}, ${m.pool ?? null}, ${m.is_mayhem_mode ?? null}, ${m.initialBuy ?? null},
              ${m.solAmount ?? null}, ${m.marketCapSol ?? null}, ${m.bondingCurveKey ?? null}, ${sql.json(msg as never)})
      on conflict (mint) do nothing`;
  } else if (msg.txType === "migrate" && typeof msg.mint === "string") {
    const m = msg as unknown as MigrateMsg;
    stats.migrations++;
    await sql`
      insert into pp_migrations (signature, mint, received_at, pool, raw)
      values (${m.signature}, ${m.mint}, ${now}, ${m.pool ?? null}, ${sql.json(msg as never)})
      on conflict (signature) do nothing`;
  } else {
    stats.other++;
    return;
  }
  await sql`update listener_sessions set last_msg_at = ${now}, messages = messages + 1 where id = ${sessionId}`;
}

async function runOnce(): Promise<string> {
  const [session] = await sql<{ id: number }[]>`insert into listener_sessions (source) values (${SOURCE}) returning id`;
  const sessionId = session!.id;
  return new Promise<string>((resolveRun) => {
    const ws = new WebSocket(URL_);
    let idleTimer: NodeJS.Timeout | undefined;
    let ended = false;
    const end = async (reason: string) => {
      if (ended) return;
      ended = true;
      clearTimeout(idleTimer);
      try { ws.close(); } catch { /* already closed */ }
      await sql`update listener_sessions set ended_at = now(), end_reason = ${reason} where id = ${sessionId}`;
      resolveRun(reason);
    };
    const armIdle = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => void end("idle-timeout"), IDLE_MS);
    };
    ws.onopen = () => {
      console.log(`[${new Date().toISOString()}] connected (session ${sessionId})`);
      ws.send(JSON.stringify({ method: "subscribeNewToken" }));
      ws.send(JSON.stringify({ method: "subscribeMigration" }));
      armIdle();
    };
    ws.onmessage = (ev) => {
      armIdle();
      let msg: Record<string, unknown>;
      try { msg = JSON.parse(String(ev.data)); } catch { return; }
      if ("message" in msg && !("txType" in msg)) return; // subscription ack
      handle(msg, sessionId).catch((e) => console.error("db error", e));
    };
    ws.onerror = (e) => console.error(`ws error: ${(e as ErrorEvent).message ?? "unknown"}`);
    ws.onclose = (e) => void end(`close ${e.code} ${e.reason}`.trim());
  });
}

async function main() {
  setInterval(() => {
    console.log(`[${new Date().toISOString()}] last 60s: creates=${stats.creates} migrations=${stats.migrations} other=${stats.other}`);
    stats = { creates: 0, migrations: 0, other: 0 };
  }, 60_000).unref();

  let delay = 1000;
  for (;;) {
    const started = Date.now();
    const reason = await runOnce();
    // Reset backoff if the connection lived a while; otherwise grow it (max 60 s).
    delay = Date.now() - started > 120_000 ? 1000 : Math.min(delay * 2, 60_000);
    console.log(`[${new Date().toISOString()}] disconnected (${reason}); reconnecting in ${delay / 1000}s`);
    await new Promise((r) => setTimeout(r, delay));
  }
}

process.on("SIGINT", async () => {
  await sql`update listener_sessions set ended_at = now(), end_reason = 'sigint' where ended_at is null and source = ${SOURCE}`;
  await sql.end();
  process.exit(0);
});

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
