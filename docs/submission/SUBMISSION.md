# Submission

## Name

Rug or Run

## One-liner

Prediction markets on the Solana memecoin trenches that create, price and resolve themselves from on-chain data.

## Description

Pump.fun graduations are counted from one withdraw-authority history on mainnet. A negative-binomial model sets the line at its median, so the market opens near 50%. The market is listed on pm-AMM (devnet, test mUSDC) with the spec hash in the creation memo, and the pool is capped by what it would cost to force the outcome. After the window, the resolver recounts from public RPC and posts an evidence hash. Anyone runs `pnpm verify -- --market <pda>` and gets the same number.

Duels (FARTCOIN, PUMP, BONK, RAY, JUP) settle on the Phoenix mark price, the same price the hedge panel shows, and the panel opens Phoenix.

## What was built during the hackathon (1–8 December 2026)

All of it. Indexer, PumpPortal listener, classifier, M1 pricing, spec, resolver, evidence, verify CLI, generator loop, JSON API, web board, market page, order ticket, guest wallet, Solflare, Phoenix duels and the hedge panel, track record, stats, share cards, and the how-it-works page. No mainnet trading.

## Links

- Repo: https://github.com/luka403/ror
- Live web: not hosted for judging. The video shows it running locally against devnet; the README has the local setup.
- Demo video: https://www.youtube.com/watch?v=rxY5n5ACdiQ (1:37)
- Cover image: https://github.com/luka403/ror/blob/main/docs/img/cover.png
- How it works: `/how` on the web app (local)

## pm-AMM bounty

### Traction

As of 8 December 2026, 17:55 UTC, `GET /api/stats` (house wallets excluded):

| | |
|---|---|
| Markets created | 48 |
| Live | 6 |
| Resolved | 42 |
| Traders | 0 |
| Trades | 0 |
| Volume | 0 mUSDC |
| Fees | 0 mUSDC |

Markets are on pm-AMM devnet. The app is not hosted yet, so there is no outside trading; these numbers are the engine's own market lifecycle, and our test wallets are excluded rather than counted as traction.

### Why pm-AMM

The markets are created by a script. There is no market maker, so an order book would sit empty. LMSR needs a subsidy and is not native to Solana. A constant-product pool treats an outcome share like a token and wipes LPs out as expiry gets close. pm-AMM's liquidity shrinks toward expiry, so a one-hour market does not ruin the LP, and it opens at the model's price.

### Depth of integration

- Markets are created, seeded, traded and resolved through `@pm-amm/sdk` on program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`.
- `initial_price_bps` is the model's price, not a hardcoded 50.
- The spec hash is a memo on the create transaction. The evidence hash is a memo on the resolve transaction.
- Seed size is a fraction of the cost to move the resolving metric, capped by the treasury.
- Duels are pm-AMM markets too. Their outcome is the Phoenix mark, and the same mark drives the hedge panel.
- The web signs with the guest key or with a Wallet Standard wallet (`signTransaction` / `signAllTransactions`) and sends on devnet only.
