# Rug or Run

Auto-generated prediction markets on the Solana memecoin trenches: created, priced and resolved automatically from on-chain data, manipulation-resistant by design.

Built for the Solana Foundation **Perps & Prediction Markets** hackathon (Dec 1–8, 2026). Markets run on [pm-AMM](https://github.com/sparkfun-labs/pm-amm) (devnet).

## Status
Build phase (Day 1, Dec 3). The plan is [`docs/PLAN.md`](./docs/PLAN.md); Phase 1 agent answers are in [`docs/agents/`](./docs/agents/).

Working today:
- Graduation indexer: pump.fun `withdraw_authority` history → decoded `CompletePumpAmmMigrationEvent`s → Postgres, backfill + live tip.
- PumpPortal listener (new tokens + migrations) as an independent cross-check.
- M1 "Graduation Pulse" pricing (NegBin), spec builder, resolver with a two-path check, evidence hashing, and a `verify` CLI.
- Read-only JSON API for the web app.
- pm-AMM devnet lifecycle spike (create with spec memo → swap → resolve → claim → LP sweep); blocked on devnet SOL for the authority wallet.

## Layout
```
packages/shared     spec schema (zod), canonical hashing, program ids
apps/engine         indexer, M1 pricing/generator/resolver, verify CLI, JSON API (one Node process + Postgres)
apps/spikes         throwaway integration spikes (pm-AMM devnet lifecycle)
db/migrations       SQL schema
docs/               plan and agent answers
```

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

Keypairs live in `keys/` (gitignored, devnet only). Never put a mainnet key there.

### RPC
Mainnet reads use two endpoints: a fast pruned one (`MAINNET_RPC_URL`, default PublicNode, ~1 day of history) and an archive (`MAINNET_ARCHIVE_RPC_URL`, default the public Solana endpoint, slow). Set both to a Helius URL once we have a key.
