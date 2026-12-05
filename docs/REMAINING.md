# What's left (status Sat Dec 5, 22:15 Belgrade)

Deadline: **Tue Dec 8, 22:00 Belgrade** (16:00 ET). Target submission **Tue 18:00** (4 h buffer).
Time left: **~72 h to the deadline, ~68 h to the target.** The app must stay live until judging ends on Dec 15.

## 1. Where we are

| Area | State |
|---|---|
| Graduation indexer (7-day backfill + follow), PumpPortal listener, tx classifier | Done, running. Recovers on its own after a network outage. |
| M1 pricing (baseline × regime, NegBin, ladder), spec builder, two-path resolver, evidence, `verify` CLI | Done. Model now ignores hours the indexer hasn't covered yet (fixed today: a 16 h gap had pushed the line from 29.5 to 10.5). |
| Generator / resolver / LP-sweep loop (`pnpm engine`) | Done, dry-run only. **Blocked on devnet SOL.** |
| JSON API, board, market page, order ticket, guest burner wallet, pool-vs-model prices | Done (preview mode). API survives a failed board item. |
| DexScreener token metadata + price recorder (display) | Done. |
| Duel (M3) board + market page with σ from our 5-min samples | Preview only. **No Pyth recorder, no duel generator/resolver.** |
| Phoenix hedge | Links only. **No live mark price / funding / hedge sizing.** |
| Solflare wallet | **Not started** (burner wallet only). |
| M2 "Class of HH:00" cohort market | **Not started.** |
| Deploy (public URL) | **Not started.** |
| README, architecture diagram, video, submission | **Not started.** |
| Uncommitted work | Pool price display, crash fixes, coverage/regime fix. |

## 2. Blocker: devnet SOL (authority `JAhjq5Lg3SU9sju8VoVhYWtTRf9bUNWbj3uAWkH4Y7F3`, balance 0)

Without it nothing trades on-chain: no live markets, no trades, no traction for the bounty.

Need: ≈ 0.028 SOL rent per market. Full cadence (24 hourly + 4 six-hour + 18 duels a day ≈ 46 markets) ≈ 1.3 SOL/day, plus ≈ 0.01 SOL per burner wallet for fees. **Ask for 10–15 SOL**; after submission, cut to hourly M1 + 4h duels to last until Dec 15.

Paths (Luka, in parallel, none needs GitHub):
1. **Hackathon Helius offer: "1 month of Helius Developer plan" for every participant** (hackathon page → Helius → dashboard.helius.dev/signup, email sign-up). Our earlier airdrop 500 was the free plan; the Developer plan is paid tier and should allow devnet airdrops.
2. **Spark / PREDICT support Telegram** `t.me/sparkdotfun/4496`: they want pm-AMM usage, ask for devnet SOL for the market authority.
3. Organizers (already asked).
4. OrbitFlare free Developer plan (Discord ticket) as a second RPC.

## 3. Plan by day (Belgrade time)

### Sat Dec 5, now → 01:00
- [x] Commit the working tree.
- [x] Pyth recorder (`pnpm pyth`, `pnpm pyth --backfill 48`, and a 1-minute job in the API) storing every Wormhole-signed update for evidence. **Off until `PYTH_API_KEY` is set:** Hermes now requires a key for all prices (free trial at app.pyth.com, Luka signs up). The on-chain fallback doesn't work either: the FARTCOIN and PUMP push-oracle accounts on mainnet stopped updating on Nov 17 (not sponsored). Until then duels use DexScreener prices, labelled display-only.
- [x] Phoenix hedge panel: live mark + hourly funding from `perp-api.phoenix.trade`, hedge notional `N·φ(z)/(σ√τ)` per leg, funding you pay/receive, links to `phoenix.trade/<SYMBOL>`, off in the last 10% of the window.
- [x] Duel σ: robust (MAD) estimator over adjacent 5-minute buckets only (a recording gap and one bad DexScreener print had pushed it to 7%/√h; now ~2%).
- Luka: Helius Developer plan sign-up + Spark Telegram message (§2) + **Pyth key at app.pyth.com**, then `pnpm pyth --backfill 48`.

### Sun Dec 6: go live (P0 the moment SOL lands)
- [ ] `pnpm spike:pmamm` full lifecycle on devnet (create → swap → resolve → claim → LP sweep).
- [ ] `pnpm engine` live: hourly + 6h M1 markets created, resolved, evidence published, unattended.
- [ ] Burner sponsor: treasury tops up each guest wallet with fee SOL + mUSDC faucet claim.
- [ ] M3 duel generator + resolver on the Pyth samples (opens at 50%, 4h blocks).
- [ ] **Deploy**: web on Vercel, engine (listener, indexer, API, runner) + Postgres on one small host (Railway / Fly / a VPS). Luka creates the accounts.
- [ ] Solflare wallet adapter next to the burner.
- [ ] Traction push starts: share the URL in trench chats and on X. **Traction is the biggest weight in the pm-AMM bounty** (users, trades, volume, fees on the pm-AMM), so every hour live counts.

### Mon Dec 7: polish + record
- [ ] Public stats page (markets created/resolved, traders, trades, volume, fees), house trades excluded.
- [ ] M2 cohort market only if Sun is done by evening; otherwise M2 as a resolved replay on the evidence page.
- [ ] Full dry run of the 3-minute script (PLAN §7).
- [ ] **Record 15:00–21:00 Belgrade** (14:00–20:00 UTC, active trench hours). Pre-create markets so some resolve on camera; replay mode as backup.
- [ ] Feature freeze 23:00.

### Tue Dec 8: ship
- [ ] README (what, why pm-AMM vs order book / LMSR / parimutuel, how to verify), architecture diagram, cost-to-rig explainer.
- [ ] Edit video ≤ 3 min, upload.
- [ ] Submit on hackathons.solana.com by **18:00**: GitHub, live URL, video; tick the pm-AMM bounty.
- [ ] Keep everything running until Dec 15.

### Cut line
- **No SOL by Sun 12:00:** stop new features; record the demo on previews + one resolved replay; ask every channel again. The demo is weak without on-chain trades.
- **SOL arrives Sun evening:** go live with M1 only, M3 stays preview; skip M2 and Solflare.
- **Always keep:** live M1 on-chain, board, trade, resolve + evidence, deploy, video.

## 4. Competition check (Dec 5)

- The hackathon has **219 submissions / 1,605 registered**. Submissions are not public until after judging, so only public GitHub repos could be checked.
- GitHub shows **40+ pm-AMM repos** made for this hackathon. The bounty is crowded.
- **No public repo does markets on trench-wide activity** (graduation counts, cohort survival) with model-set lines and a mainnet-slot resolver. Closest:
  - **TailCall:** single long-tail token "keeps ≥ $Y liquidity in 7 days", parimutuel, CoinGecko evidence anchored by Memo.
  - **Five-Minute Forecast:** 5-min UP/DOWN on memecoin pools, off-chain play credits, no wallet.
  - **FlashMarkets, StrikePulse, PythMarkets, Strike:** machine-created and machine-resolved Pyth price markets on pm-AMM, some with a public verifier.
  - **Agen Bukti, Signal Market:** pm-AMM markets with a public evidence trail.
  - **PumpMarket** (pump.fun's own hackathon, mainnet): "will this token graduate within 1h", parimutuel. Per-token, not aggregate, not AMM.
- **"Perp hedge for prediction markets" is crowded** (PerpCast, DeltaShield, Cadence, OneMargin, AEGIS, SolBasis and more). Keep the Phoenix hedge as a supporting beat, not the headline.
- **Our headline:** trench-native, aggregate markets that open by themselves, are priced by a model, are capped by the cost to rig them, and settle from mainnet slots anyone can re-count.
