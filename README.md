# Rug or Run

[![Rug or Run — watch the demo](docs/img/cover.png)](https://www.youtube.com/watch?v=rxY5n5ACdiQ)

**Prediction markets on the Solana memecoin trenches.** A market creates itself every hour, a statistical model sets the line, people trade it on [pm-AMM](https://github.com/sparkfun-labs/pm-amm), and the outcome is a count anyone can re-run from public Solana RPC.

Example: *"More than 30.5 pump.fun graduations between 19:00 and 20:00 UTC?"* It opens near 50%, because the line is the model's median.

Built for the Solana Foundation **Perps & Prediction Markets** hackathon (1–8 December 2026), Grand track + pm-AMM bounty. Trading is **devnet only**, in test mUSDC. There is no mainnet signing path.

**Demo video (1:37):** https://www.youtube.com/watch?v=rxY5n5ACdiQ

**Not hosted.** The video shows the app running locally against devnet; [Run locally](#run-locally) has the setup. The markets themselves are public on pm-AMM devnet, so anyone can inspect them and re-run `pnpm verify` without our server.

## Screenshots

| Board | Hourly market |
|---|---|
| ![Board](docs/img/board.png) | ![Market](docs/img/market.png) |
| **Why this line + track record** | **Duel + Phoenix hedge** |
| ![Why this line](docs/img/why-line.png) | ![Hedge on Phoenix](docs/img/hedge.png) |
| **Resolution evidence** | **Duel** |
| ![Evidence](docs/img/evidence.png) | ![Duel](docs/img/duel.png) |

## How it works in one minute

1. **Created.** The indexer reads every pump.fun migration from one withdraw-authority history on mainnet. Ten minutes before each hour the generator opens a pm-AMM market on devnet and writes the spec hash in the creation memo. Nobody types the question.
2. **Priced.** The line is a 7-day same-hour baseline times a live regime factor, modelled as a negative binomial and set at the median, so the market opens near 50%. `initial_price_bps` is the model's price.
3. **Capped.** The pool is never bigger than the cost to rig it: forcing one extra graduation costs a few SOL, and the seed is sized from that.
4. **Resolved.** After the window the resolver recounts from public RPC, signs only if that matches the index, and posts the evidence hash on-chain. `pnpm verify -- --market <pda>` gives anyone the same number.
5. **Duels.** FARTCOIN, PUMP, BONK, RAY and JUP pairs settle on the Phoenix mark price. The hedge panel shows that same mark and opens Phoenix.

## What to look at

1. The board. Hourly graduation markets and duels (FARTCOIN, PUMP, BONK, RAY, JUP). Each card is either **On-chain** or **Preview**.
2. A market. The big percent, why the line was set, the 24-hour track record, and the order ticket. Guest wallet works with zero clicks. **Connect wallet** is Solflare (or any Wallet Standard wallet) on devnet.
3. A duel. It settles on the Phoenix mark price. The hedge panel uses that same price and opens Phoenix.
4. **How it works** at `/how`, including why the pool is pm-AMM.
5. `/stats`. Markets, traders, trades, volume and fees. House wallets are excluded.

## Architecture

```mermaid
flowchart LR
  subgraph mainnet [Solana mainnet]
    Pump[pump.fun withdraw authority]
  end
  Pump --> Indexer[Indexer and classifier]
  Indexer --> Model[NegBin line]
  Model --> Engine[Generator and resolver]
  Engine --> AMM[pm-AMM on devnet]
  Engine --> API[JSON API :8787]
  API --> Web[Next.js web]
  Web --> AMM
  Engine --> Evidence[Evidence memo]
  Evidence --> Verify["pnpm verify"]
  Phoenix[Phoenix mark candles] --> Engine
  Phoenix --> Web
```

Pump.fun migrations are read from one withdraw-authority history on mainnet. The model turns that history into a line. The engine lists the market on pm-AMM with the spec hash in a memo, and later resolves it only if a fresh RPC count matches the index. The web is a client of the JSON API. Duels read Phoenix mark-price candles, the same series the hedge panel shows.

## Created, priced, resolved, and the cost to rig

The indexer counts distinct mints whose bonding curve migrated to PumpSwap inside the window. The line is a 7-day same-hour baseline times a regime factor, modelled as a negative binomial, then set at the median plus one half so the open is near 50%. The generator creates the pm-AMM market ten minutes before the window and writes `ror:v1:spec:<sha256>` in the creation transaction. After the window, the resolver recounts from public RPC and posts `ror:v1:resolve:<evidence sha256>`. Anyone runs `pnpm verify -- --market <pda>` and gets the same number.

The pool is sized from the cost of forcing the outcome. Moving the graduation count by one is about the cost of pulling a curve forward (on the order of a few SOL). The seed is a fraction of that cost times the model's uncertainty, and it is capped by the treasury. The market is never bigger than the cost to rig it, so the profit from cheating the count does not cover the pool you would have to push through.

## Built during the hackathon (1–8 December 2026)

Everything in this repo was built in that week:

- Graduation indexer, PumpPortal listener, and the transaction classifier, running against mainnet.
- M1 pricing (negative binomial, leave-one-out regime), the spec, the resolver, the evidence memo, and `pnpm verify`.
- The generator / resolver loop (`pnpm engine`) and the JSON API.
- The web board, market page, order ticket, guest burner wallet, and Solflare via the Wallet Standard.
- Duels, including PUMP vs RAY and PUMP vs JUP, listed and resolved from Phoenix mark candles, with the hedge panel.
- The 24-hour track record on hourly markets, `/stats`, share-on-X, and per-market Open Graph images.
- The how-it-works page and this README.

## Open source we use

- [pm-AMM SDK](https://github.com/sparkfun-labs/pm-amm) (`@pm-amm/sdk`) for the on-chain markets
- [Next.js](https://nextjs.org) for the web app
- [@solana/web3.js](https://github.com/solana-labs/solana-web3.js) for RPC and transactions
- [postgres.js](https://github.com/porsager/postgres) for the engine's Postgres access

## Run locally

Requires Node ≥ 22, pnpm 10, Docker.

```bash
pnpm install
cp .env.example .env          # defaults work without any keys
pnpm db:up && pnpm db:migrate # Postgres on localhost:55432
```

| Command | What it does |
|---|---|
| `pnpm listen` | PumpPortal listener → `pp_creates`, `pp_migrations` (run 24/7) |
| `pnpm index` | 7-day graduation backfill, then follow the tip (run 24/7) |
| `pnpm api` | JSON API on `http://localhost:8787/api/health` |
| `pnpm --filter @ror/engine price-m1` | price the next hour's M1 market for each candidate universe |
| `pnpm engine` | generator + resolver + LP sweeper loop (needs the devnet authority funded) |
| `pnpm verify -- --spec <file>` / `--market <pda>` | recompute a market's outcome from public RPC and check its memos |
| `pnpm spike:pmamm` | pm-AMM devnet lifecycle spike (~6 min) |
| `pnpm spike:count` | count one past hour on-chain and diff against PumpPortal |
| `pnpm test` | unit tests |
| `pnpm --filter @ror/web dev --port 3301` | the web app at `http://localhost:3301` (no Postgres required if the API is already up) |

Keypairs live in `keys/` (gitignored, devnet only). Never put a mainnet key there.

### RPC
Mainnet reads use two endpoints: a fast pruned one (`MAINNET_RPC_URL`, default PublicNode, ~1 day of history) and an archive (`MAINNET_ARCHIVE_RPC_URL`, default the public Solana endpoint, slow). Any provider URL (Helius, Triton, ...) works in both.

## Security

See [`docs/SECURITY.md`](docs/SECURITY.md) for the trust model, what was hardened, and what must change before anything touches mainnet.
