// Read-only JSON API for the web app (PLAN §6). Plain node:http, CORS open, no auth: everything
// here is public by design (specs, evidence, counts).
//
//   GET /api/health                 indexer coverage + listener status
//   GET /api/markets[?status=x]     market list (newest first)
//   GET /api/markets/:id            one market by spec hash or market PDA: spec, pricing, evidence
//   GET /api/pulse                  live graduation count for the current UTC hour + recent graduations
//   GET /api/hourly?hours=48        hourly graduation counts (chart)
//   GET /api/board                  every listed + preview market with live probabilities
//   GET /api/board/:id              one board market with chart, model breakdown and legs
//   GET /api/stats                  traction: markets, traders, trades, volume, fees (house wallets excluded)
//   POST /api/sponsor {wallet}      top up a player wallet with devnet SOL for fees (+ mUSDC if it has none)
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { sql } from "./db/client.ts";
import { coverage, hourlyCounts, UNIVERSES, windowCount } from "./m1/counts.ts";
import { quoteLabel } from "@ror/shared";
import { board, boardMarket, startBoardJobs } from "./board/board.ts";
import { stats, syncMarketTxs } from "./stats/trades.ts";
import { sponsor } from "./sponsor.ts";

const PORT = Number(process.env.API_PORT ?? 8787);
// Loopback only: the API is reached through a reverse proxy (ngrok locally, Caddy on a server), which is
// what makes the proxy-appended client IP below trustworthy. Set API_HOST=0.0.0.0 only behind a firewall.
const HOST = process.env.API_HOST ?? "127.0.0.1";
const HOUR = 3_600_000;
const universe = UNIVERSES[process.env.M1_UNIVERSE ?? "sol_usdc"]!;

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    // The web sends ngrok-skip-browser-warning when the API sits behind a free ngrok tunnel.
    "access-control-allow-headers": "*",
    "cache-control": "public, max-age=5",
  });
  res.end(JSON.stringify(body, (_k, v) => (typeof v === "bigint" ? v.toString() : v)));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 4096) throw new Error("body too large");
  }
  try {
    return JSON.parse(body || "{}");
  } catch {
    return {};
  }
}

/** Client IP as our proxy saw it: the rightmost X-Forwarded-For entry. Earlier entries are client-supplied. */
function clientIp(req: IncomingMessage): string {
  const xff = String(req.headers["x-forwarded-for"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return xff.at(-1) ?? req.socket.remoteAddress ?? "?";
}

async function health() {
  const cov = await coverage();
  const [listener] = await sql`select started_at, last_msg_at, messages from listener_sessions where ended_at is null order by id desc limit 1`;
  return { coverage: cov, listener: listener ?? null, universe, now: new Date().toISOString() };
}

async function markets(status: string | null) {
  return sql`
    select spec_hash, market_id::text, market_pda, status, outcome, window_start, window_end, trading_end, resolve_after,
           spec->>'title' as title, spec->'resolve'->>'line' as line, spec->'pricing'->>'p0' as p0,
           spec->'seed' as seed, create_sig, resolve_sig, evidence_hash, template
    from markets ${status ? sql`where status = ${status}` : sql``}
    order by window_start desc limit 200`;
}

async function market(id: string) {
  const [row] = await sql`select *, market_id::text from markets where spec_hash = ${id} or market_pda = ${id}`;
  return row ?? null;
}

async function pulse() {
  const now = Date.now();
  const start = Math.floor(now / HOUR) * HOUR;
  const count = await windowCount(new Date(start), new Date(now + 60_000), universe);
  const recent = await sql`
    select g.mint, g.block_time, g.signature, g.quote_mint, g.is_mayhem, g.creator, g.pool,
           coalesce(m.name, c.name) as name, coalesce(m.symbol, c.symbol) as symbol, m.image_url, m.market_cap
    from graduations g left join pp_creates c using (mint) left join token_meta m using (mint)
    order by g.block_time desc limit 25`;
  const [open] = await sql`
    select spec_hash, market_pda, spec->'resolve'->>'line' as line, spec->>'title' as title
    from markets where template = 'count_events' and window_start = ${new Date(start)} and status in ('created','resolving')
    limit 1`;
  return {
    window: { start: new Date(start).toISOString(), end: new Date(start + HOUR).toISOString() },
    count,
    market: open ?? null,
    recent: recent.map((r) => ({ ...r, quote: quoteLabel(r.quote_mint as string) })),
  };
}

async function hourly(hours: number) {
  const to = Math.floor(Date.now() / HOUR) * HOUR + HOUR;
  const from = to - hours * HOUR;
  const counts = await hourlyCounts(new Date(from), new Date(to), universe);
  return Array.from({ length: hours }, (_, i) => {
    const h = from + i * HOUR;
    return { hour: new Date(h).toISOString(), count: counts.get(h) ?? 0 };
  });
}

// A stray rejection in a background job must not take the board down mid-demo: log it and keep serving.
process.on("unhandledRejection", (e) => console.error("unhandledRejection:", e));

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://x");
    const parts = url.pathname.split("/").filter(Boolean);
    if (req.method === "OPTIONS") return send(res, 204, null);
    if (parts[0] !== "api") return send(res, 404, { error: "not found" });
    switch (parts[1]) {
      case "health":
        return send(res, 200, await health());
      case "markets":
        if (parts[2]) {
          const m = await market(parts[2]);
          return m ? send(res, 200, m) : send(res, 404, { error: "unknown market" });
        }
        return send(res, 200, await markets(url.searchParams.get("status")));
      case "pulse":
        return send(res, 200, await pulse());
      case "board":
        if (parts[2]) {
          const b = await boardMarket(decodeURIComponent(parts[2]));
          return b ? send(res, 200, b) : send(res, 404, { error: "unknown market" });
        }
        return send(res, 200, await board());
      case "stats":
        return send(res, 200, await stats());
      case "sponsor": {
        if (req.method !== "POST") return send(res, 405, { error: "POST {wallet}" });
        const { wallet } = await readJson(req);
        if (typeof wallet !== "string") return send(res, 400, { funded: false, reason: "wallet required" });
        const r = await sponsor(wallet, clientIp(req));
        return send(res, r.funded ? 200 : 429, r);
      }
      case "hourly":
        return send(res, 200, await hourly(Math.min(24 * 8, Number(url.searchParams.get("hours") ?? 48))));
      default:
        return send(res, 404, { error: "not found" });
    }
  } catch (e) {
    console.error(e);
    send(res, 500, { error: "internal error" });
  }
}).listen(PORT, HOST, () => console.log(`api on http://${HOST}:${PORT}/api/health`));

startBoardJobs();

// Devnet transactions on our markets, every 30 s, for /api/stats. One run at a time.
let syncing = false;
setInterval(async () => {
  if (syncing) return;
  syncing = true;
  try {
    await syncMarketTxs();
  } catch (e) {
    console.error(`syncMarketTxs: ${(e as Error).message}`);
  } finally {
    syncing = false;
  }
}, 30_000);
