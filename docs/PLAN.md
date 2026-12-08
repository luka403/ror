# Rug or Run: merged plan (Phase 1 → build)

> Status: **decision draft, 2026-12-02 23:00 Belgrade.** Merges six Phase 1 design reviews (internal, not in this repo) and re-checks the facts they disagreed on.
> Deadline: **Tue Dec 8, 16:00 ET = 22:00 Belgrade = 21:00 UTC.** Judging runs until Dec 15, so the app must stay live until then.
> Legend: **[V]** = verified on 2026-12-02 (source in §13), **[A#]** = claim from agent # not re-checked, **(est)** = estimate.

---

## 0. Decision in one screen

**Wedge:** *the Trenches tab.* Prediction markets on aggregate trench activity that open by themselves, are priced by a model, and settle from a public script whose evidence anyone can re-check. One indexer, one generic resolver, spec templates on top.

**Pitch:** "Rug or Run: prediction markets on the Solana trenches that create, price and settle themselves from on-chain data. Never bigger than the cost to rig them, and hedgeable on Phoenix."
**Tagline:** "Bet on the trenches, not on a dev."

| # | Market (v1 BUILD) | Family | Why it is in | Resolves on camera? |
|---|---|---|---|---|
| M1 | **Graduation Pulse:** "More than 29.5 pump.fun graduations between 14:00 and 15:00 UTC?" | A | All 6 agents put it in their top 3. Smallest data surface, best pm-AMM fit, cheap end-to-end proof. Every graduation is enumerable from one address with free RPC (§11). | Yes (1h, or 15-min variant) |
| M2 | **Rug or Run: Class of 14:00:** "Will at least k of the 23 coins that graduated 13:00–14:00 still be worth ≥ 50% of their start price at 20:00?" | NEW (A × D) | The brand market. Aggregate, so no single dev controls it. Tile grid that turns green/red. | Yes (2h demo horizon) |
| M3 | **Hedgeable Duel:** "Will FARTCOIN outperform PUMP by 20:00 UTC?" + "Hedge on Phoenix" panel | B1 (growth, not level) | The perps tie-in. Opens at 50% by construction. Both legs have Phoenix perps and Pyth feeds [V]. | Traded on camera; resolved instance pre-created |

**Stretch, in order:** S1 AI narrative basket (spec variant of M3) → S2 graduation quartile buckets (pm-AMM group market) → S3 per-token "Rug or Run at the bell" (cohort of one) → S4 vamp ratio (hand-approved pair).
**Roadmap (one slide):** wrapper program with OI caps and challenge window, dev commitment bond (pm-AMM Bet Vault v2), sustained-MC club, launchpad war, Trench Index perp on Phoenix.
**Cut:** launch counts/graduation *rate* (sybil at ~$1–2 per launch), "dev X's next launch" (insider), week/month windows (cannot resolve before Dec 8), holder counts in resolution (not reproducible).

**Biggest open decision for Luka:** coding has not started and Cursor is unavailable for a few days. Every day without code removes one of the six build days (§9 has a cut line). Claude Code in this repo can start the Day-1 spikes now.

---

## 1. What the brief gets wrong (found by the agents, re-checked here)

| Brief says | Reality | Source |
|---|---|---|
| pm-AMM candidate = `Mattdgn/pm-amm` | Bounty uses **`sparkfun-labs/pm-amm`**, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` (same ID devnet and mainnet), SDK `@pm-amm/sdk@0.2.0`. Mattdgn is the April ancestor; its source does not match its deployed binary. | [V] repo + npm; [A6] on-chain |
| pm-AMM is binary only | Also 2–32-leg group markets and bet/commitment vaults. Binary is still our default. | [A5][A6] |
| A helper suggests L0 from budget and σ | `suggest_l_zero` ignores σ except for a warning flag. On-chain L0 is derived from the **seed deposit and seed price**. We send only two numbers per market: `initial_price_bps` and seed D. | [A6] |
| Trading and resolution are separate | `swap` fails once `now ≥ end_ts`; `resolve_market` needs `now ≥ end_ts`, authority = creator, one-shot, final. **No early resolution, no halt, no void, no correction.** | [V] `swap.rs:147-148`, `resolve_market.rs:16,31-32` |
| — | 2% fee on the USDC leg, 50/50 protocol DAO / market creator. We are the creator, so we earn 1% of volume. LPs get no fee. | [V] `swap.rs:22-23,241` |
| — | Market duration > 300 s; initial price 1–99%. | [V] `initialize_market.rs:109-131` |
| Submission: ≤3-min video, devnet OK | December page: **at least one link** (GitHub, live demo or video). The pm-AMM jury wants a **deployed devnet URL with burner wallets**; video is a bonus. We ship all three. | [V] hackathon page, hackathon.md |
| Judges want working demos | Exact wording: "could this be a real product that people will actually use?" and "**Pick one wedge and make it excellent.**" | [V] |
| PREDICT bounty = $1,000 prize | $1,000 **investment, not a grant**. Traction (users, trades, volume, fees on the pm-AMM) is the biggest weight. "No winner" is possible. | [V] |
| A is near-unmanipulable | True in bulk, false at the margin. The cheapest attack is **pulling forward curves that are already 85–95% complete** (≈0–3 SOL net each, limited by how many such curves exist). A full self-bond costs ≈16–20 SOL net. A close hourly market is cheap to flip. Say "**manipulation-capped**". | [A1][A2][A4] |
| `sources: ["pumpfun","pumpswap"]` | PumpSwap pools are permissionless, so "pumpswap" lets in any token. Universe = mints created by the pump program; price only on the **canonical** pool. | [A2][A4] |
| `minLiquidityUsd: 50000`, `minHolders: 300` | Liquidity in a canonical burned-LP pool is a function of price (always ≈$97k at $1M FDV). 300 sybil holders cost ≈$1. Holder counts at a past slot cannot be re-derived by anyone. Not used for resolution. | [A2][A3][A4] |
| WIF vs POPCAT: higher MC | Opens at ≈1.00 (caps differ ~5×). Use **relative growth** from a frozen reference. | [A2][A3][A6] |
| `P(MC_T > K) = Φ(ln(MC_0/K)/(σ√T))` | Missing the −σ²T/2 term, and it prices a terminal event, not a "crossed and sustained" one. We avoid fixed thresholds on single fresh tokens in v1. | [A3][A6] |
| Graduation rate ~0.2% in June | The Block (Jul 29) implies ~0.8% June average; another source says 0.26% 7-day avg in June. Do not quote either in the pitch; use our own measured numbers. | [A4], WebSearch |
| Helius budget | Hackathon gives the Helius **Developer plan free for one month** (10M credits, 50 rps; message @bradyowen on Telegram) and OrbitFlare Developer free for one week. | [V] |
| — | **Pyth Hermes now needs an API key for all prices** (latest returned 401 today). Feed metadata is still public. | [V] |
| SOL ≈ $90 or $150 (agents) | **SOL ≈ $71.5** (CoinGecko $71.56, Phoenix SOL perp mark $71.46, 2026-12-02 21:55 UTC). All $ figures below use $72. | [V] |

---

## 2. Where the agents disagreed, and what we chose

| Question | Options on the table | Choice | Why |
|---|---|---|---|
| What counts as a "graduation"? | Curve `CompleteEvent` [A4] vs migration [A2][A6] | **Migration that creates the canonical pool** (`CompletePumpAmmMigrationEvent`), deduped by mint, for both M1 and M2. | Every `migrate`/`migrate_v2` transaction touches pump's `withdraw_authority` account, so `getSignaturesForAddress` on that one address lists every graduation with free, standard RPC [V §11]. `CompleteEvent` sits inside ordinary buy transactions and has no such index. Migration lags completion by seconds, which only matters at window edges and is deterministic either way. |
| Survival rule for M2 | Permanent death after 2 h below 20% [A2] vs terminal TWAP at T [A4][A5][A6] | **Terminal** (end TWAP vs reference) | pm-AMM cannot halt or resolve early, so path-dependent "decided early" markets leak the pool to whoever watches the chain. |
| Per-token "rug or run" first-passage market [A1] | BUILD [A1] vs bad AMM fit + insider dump direction [A2][A6] | **Brand lives in M2's tile grid.** Per-token version is stretch S3, terminal, tiny seed, labelled insider-exposed. | Keeps the degen screenshot (every coin is a tile with RUN/RUG) without listing markets a dev can win by dumping. |
| Duel data source | Pyth [A2] vs own multi-DEX pool replay [A3][A6] vs pump-native pools only [A4] | **Pyth**, with the raw signed price updates stored in the evidence bundle | S effort; legs are Phoenix-listed. Signed updates let anyone verify prices without a Pyth key. Fallback in §8. |
| Duel pair | WIF/POPCAT (brief) vs FARTCOIN/PUMP [A5] | **FARTCOIN, PUMP, BONK** (all three have Phoenix perps and Pyth feeds) | Only Phoenix-listed legs give the hedge story. WIF/POPCAT have no Phoenix perp [V]. |
| Ladders | 25/50/75 rungs everywhere [brief][A4] vs median only [A3][A5] | **Median line for ≤6h; 3 rungs only for 24h** | Off-median rungs tie up most of the seed as a directional bag and get decided early. |
| "Organic" graduation filter (≥5 min to bond, ≥50 buyers) [A3] | Filter vs raw count [A2][A5] | **Raw count in v1**, bundle share shown but not resolving. Organic count is a second spec if time allows. | Smaller resolver, and the hourly organic count would be too small for a meaningful line. |
| Halts, OI caps, void [A2] | Needed for real money | **Not available on the pm-AMM.** v1 uses `end_ts` = trading close, a seed sized by manipulation cost, a UI soft cap, a "cost to rig" badge and a fallback outcome per spec. A wrapper program is roadmap. | Honest about what devnet v1 enforces. |
| USD conversion | Frozen SOL/USD [A4] vs Pyth [A2] | **Not needed in v1.** M1 is a count, M2 is a ratio in quote units, M3 is a ratio of two USD prices. | Removes an oracle from the trust path. |
| Telegram bot vs Blinks vs share cards | [A1][A5] | **None in the core.** X share card is stretch. | Scope. |

---

## 3. pm-AMM ground rules (apply to every market)

1. **`end_ts` = trading close.** For TWAP-ending markets, `end_ts` = start of the final averaging window. Resolution happens after the observation window plus a finality buffer.
2. **Create and seed in one transaction** with `initial_price_bps` from the model (list only if P0 ∈ [0.15, 0.85]; target 0.35–0.65).
3. **`market_id` = first 48 bits of sha256(canonical spec JSON).** The same transaction carries a Memo `ror:v1:spec:<sha256>`. Anyone can recompute the market address from the published spec. Use the SDK's `ix.*` builders, not `send.createMarket` (random ID).
4. **Our resolver key is the market authority.** It creates, seeds, resolves and collects the 1% creator fee. Resolution transaction carries a Memo `ror:v1:resolve:<evidence sha256>`.
5. **Two-path check before signing** (resolution is final): live DB result must equal a fresh RPC replay. If they differ, do not sign; alert.
6. **Every spec names a fallback outcome** for "data unavailable at end + 2 h". There is no void.
7. **Seed D** = min(treasury cap, 0.2 × c × s_total), where c = dollar cost to move the resolving metric by one unit and s_total = predictive standard deviation at creation. Equivalent to [A3]'s `L0 ≤ 0.5·c·s_1` rule for a pool opening at 0.5. Show c and D on every market card ("Cost to rig ≈ $X · pool $Y").
8. **House LP lifecycle:** after resolution, `claim_lp_residuals` → `claim_winnings` → reuse the mUSDC. Track per-market P&L (LVR paid vs 1% fee earned): expected LP cost ≈ D/2, break-even ≈ 50 × D of volume.
9. **Budget:** ≈0.028 SOL rent per market, not reclaimable. mUSDC faucet: 1,000 per claim, 1 claim per wallet per hour. Pre-fund a treasury wallet from several builder wallets from Day 1.
10. **Compute:** swap ≈ 0.5–0.62M CU, so one swap per transaction with an explicit ~800k CU limit [A6].

---

## 4. Market catalog v1

### M1. Graduation Pulse (flagship)

- **Question:** "More than {line} pump.fun graduations between {start} and {end} UTC?"
- **Universe:** mints created by the pump program (`create`/`create_v2`) with `quote_mint ∈ {SOL, USDC}` and `is_mayhem_mode == false`. Each mint counts once.
- **Metric:** `G` = number of distinct mints with a `CompletePumpAmmMigrationEvent` (pump `migrate`/`migrate_v2` that creates the canonical PumpSwap pool) in a finalized, successful transaction whose slot is in `[S(start), S(end))`, where `S(t)` = first slot with `blockTime ≥ t`.
- **Enumeration (anyone can re-run):** `getSignaturesForAddress(withdraw_authority)` over the slot range, where `withdraw_authority` is read from pump's Global account and frozen in the spec (today `39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg` [V]). About 40% of successful transactions there are no-op `MigrateV2` calls (log: "Bonding curve already migrated", no inner instructions) and ~7% fail (racing migrators) [V], so count only transactions whose **inner instructions** contain the migration event. Decode events from inner instructions, never from logs: logs are truncated on some migrations [V].
- **Resolution:** YES iff `G > line`. Lines are always k + 0.5. Fallback outcome: NO.
- **Windows:** 1h (default, runs every hour), 15 min (demo; μ ≈ 7 at today's rate), 24h flagship with 3 rungs.
- **Timing:** create at `start − 10 min`; `end_ts = end`; resolve at `end + 3 min`.
- **Line (pricing engine):**
  - Baseline `b(h)` = trimmed mean of the count in the same UTC hour over the last 7 days (drop min and max). `E_win = Σ b(h)` over the window.
  - Regime factor (Gamma-Poisson shrinkage) `m̂ = (a0 + N_obs) / (a0 + E_obs)` over the last 48 h with weights `2^(−age/3h)`, `a0 = 11`, clipped to [1/3, 3]. If it hits the clip, pause creation (regime break).
  - Predictive `G ~ NegBin(μ = m̂·E_win, Var = μ + μ²·(CV² + 1/(a0 + N_obs)))`, CV = 0.10 (1h), 0.15 (≥6h). Re-fit CV by backtest until the PIT histogram is flat.
  - `line = F⁻¹(0.5)` + 0.5; `P0 = 1 − F(⌊line⌋)`; `initial_price_bps = round(10⁴·P0)`. 24h: rungs at F⁻¹(0.25/0.5/0.75).
  - Pause count markets for 48 h after any pump program upgrade or global-config change, then rebuild the baseline from post-change data.
- **Seed:** c ≈ 3 SOL ≈ $215 (pull-forward of a ≥90% curve), s_total ≈ √Var. At today's ~29/h: μ ≈ 29, sd ≈ 6, so 1h D ≈ $250; 24h: D ≈ $1–2k, capped by treasury.
- **Display, not resolution:** bundle share of each graduation (creator + same-slot buyers ≥ 50% of curve supply) and the live inventory of curves ≥ 80% complete.
- **Evidence:** sorted `(slot, txIndex, signature, mint, quote_mint)` list, spec hash, IDL commit, resolver git SHA.
- **Completeness:** the `withdraw_authority` history is the full list; the live PumpPortal `subscribeMigration` feed only drives the UI counter. Fingerprint pump's Global account at creation; if `withdraw_authority` changes mid-window, fall back to a Helius Parsed Events scan and say so in the evidence.

### M2. Rug or Run: Class of HH:00 (brand market)

- **Question:** "Class of 14:00: will at least {k} of the {N} coins that graduated 13:00–14:00 UTC still be worth ≥ 50% of their start price at 20:00?"
- **Cohort (frozen in the spec):** mints in the M1 universe whose canonical PumpSwap pool was created (migration) in `[H, H+Δ)`. One mint per creator wallet (earliest). Create the market only if N ≥ 8.
- **Canonical pool:** `PDA(pump_amm, ["pool", 0u16, PDA(pump, ["pool-authority", mint]), mint, quote_mint])` [A4]. All other pools are ignored.
- **Price:** post-trade price from each PumpSwap Buy/Sell event: `(quoteVault + virtual_quote_reserves) / baseVault`, vault balances from `meta.postTokenBalances` [A4]. The events' own reserve fields are pre-trade [V 2026-12-03], so do not use them as the post-trade price. Quote units, so no USD needed.
- **Reference:** `P_ref,i` = time-weighted price over `[mig+10m, mig+20m)` (skips BOOST's first 5 minutes). Frozen in the spec.
- **Survivor:** `TWAP_i[T−30m, T) ≥ ρ·P_ref,i`, ρ = 0.5 default (model may choose ρ ∈ {0.25, 0.5, 1.0} so the per-token base rate is 0.3–0.6). A pool with no trades carries its last price forward.
- **Resolution:** YES iff survivors `≥ k`. Fallback: NO.
- **Windows:** demo Δ = 1h, horizon 2h; standard Δ = 1h, horizon 6h; daily Δ = 6h, horizon 24h.
- **Timing:** create at `H + Δ + 20 min` (all references known); `end_ts = T − 30 min`; resolve at `T + 3 min`.
- **Line:** per-token survival `p_i` from the empirical rate in backfilled cohorts, bucketed by `ln(P_now,i / (ρ·P_ref,i))`; Poisson-binomial distribution of survivors; `k` = median, so P0 ≈ 0.5.
- **Seed:** keeping one token alive costs ≈ 5–20 SOL ($360–1,440) [A2]; s_total = √Σ p_i(1−p_i) ≈ 2 → D ≈ $150.
- **Insider note:** each dev can rug their own token (pushes NO), but controls ≈ 1/N of the outcome after per-creator dedupe.
- **UI:** grid of N tiles that turn green (RUN) or red (RUG) from the live price; each tile links to its evidence; tooltip shows "wick ignored: TWAP 0.42× ref".
- **Evidence:** per mint `P_ref`, the end TWAP, and the swap signatures that set each price step.

### M3. Hedgeable Duel + Hedge on Phoenix

- **Allowlist v1 (Phoenix perp + Pyth feed, both [V]):** FARTCOIN, PUMP, BONK (Phoenix symbol `kBONK`). Pairs: FARTCOIN/PUMP, FARTCOIN/BONK, PUMP/BONK. Extended allowlist without the hedge: WIF, POPCAT, PENGU (Pyth only).
- **Question:** "Will FARTCOIN outperform PUMP between now and 20:00 UTC?"
- **Metric:** `r_X = ln(TWAP_end,X / TWAP_ref,X)`. `TWAP_ref` = mean of 1-min Pyth prices over `[t0 − 60m, t0)`, published in the spec at creation. `TWAP_end` = mean over `[T − W, T)`.
- **Resolution:** YES iff `r_A − r_B > 0`; exact tie → NO. Samples with conf/price > 2% are replaced by the last valid one; if > 20% of end samples of either leg are invalid → fallback NO.
- **Windows:** daily 24h (W = 60 min), 4h (W = 20 min), demo 1h (W = 10 min).
- **Timing:** jitter creation ±10 min; `end_ts = T − W`; resolve at `T + 2 min`.
- **Line:** `initial_price_bps = 5000`. No momentum tilt (a public tilt is a free edge). σ of ln(A/B) from our recorded 1-min Pyth history sizes the seed and drives the hedge panel only.
- **Seed:** cheaper leg sets c. FARTCOIN 24h volume ≈ $8.3M [V], so bending its 1h TWAP by 1% costs ≈ ½ × 1% × (1–3 × $345k) ≈ $1.7–5k (est, [A2] formula). With a 24h σ of the ratio of ~6–10%, D ≈ 0.2 × $3k × 6–10 ≈ $3–6k for 24h, capped by treasury on devnet.
- **Hedge panel:** Phoenix public API, no key [V]: `GET https://perp-api.phoenix.trade/v1/market/{SYMBOL}/mark-price`, `GET .../v1/funding/{SYMBOL}/rates`. Shows "Your 200 YES ≈ long $X FARTCOIN / short $X PUMP → hedge: short FARTCOIN-PERP, long PUMP-PERP", with per-leg notional `N·φ(z)/(σ√τ)`, funding, and a deep link to Phoenix / Solflare Perps. Display only; greyed out in the last 10% of the window.
- **Evidence:** every sample `(feedId, publishTime, price, conf, expo)` plus the **raw signed Pyth update** it came from, so anyone can verify prices without a Pyth API key.

### Stretch

- **S1 AI narrative basket (spec variant of M3).** Two baskets of 2–4 tokens from the Pyth allowlist. Claude proposes labels and members from structured fields only (symbol, allowlist entry, category tags, MC, 30-day return); never from token descriptions or socials (prompt-injection surface). A validator rejects anything off-allowlist. Weights ∝ √MC capped at 0.35; basket return `Σ w_i·clip(r_i, ±ln 3)`. Prompt and output hashes go in the spec. This is the "AI proposes, math resolves" beat.
- **S2 Graduation quartile buckets.** pm-AMM group market with 4 legs whose edges sit at the model's quartiles, so the program's forced 25% seed equals the model price. Strong "depth of integration" signal for the bounty.
- **S3 Rug or Run at the bell.** M2 with N = 1 (a single fresh graduate). Tiny seed, "insider-exposed" label.
- **S4 Vamp ratio.** Terminal ratio of a hand-approved (original, vamp) pair at T; seed ≤ $25. Only if a real vamp swarm shows up during recording.

---

## 5. Spec schema v1 (one resolver, many specs)

Every market is one JSON document. Its sha256 is the market ID and is committed on-chain at creation. Field names are a proposal for `packages/shared`. Example: an M1 instance.

```json
{
  "v": 1,
  "template": "count_events",
  "title": "More than 29.5 pump.fun graduations between 14:00 and 15:00 UTC?",
  "universe": {
    "type": "pump_program_mints",
    "programs": { "pump": "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P", "pumpAmm": "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA" },
    "idlCommit": "<git sha of pump-public-docs>",
    "globalFingerprint": "<sha256 of pump Global account data at creation>",
    "quoteMints": ["SOL", "USDC"],
    "excludeMayhem": true
  },
  "metric": {
    "event": "CompletePumpAmmMigrationEvent",
    "enumerateVia": "39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg",
    "dedupe": "mint"
  },
  "aggregate": "count",
  "window": { "start": "2026-12-07T14:00:00Z", "end": "2026-12-07T15:00:00Z", "slotRule": "first_slot_blockTime_gte" },
  "trading": { "endTs": "2026-12-07T15:00:00Z" },
  "resolve": { "op": ">", "line": 29.5, "tie": "NO", "fallback": "NO", "after": "end+180s" },
  "pricing": { "model": "negbin_v1", "mu": 29.1, "var": 38.2, "p0": 0.47, "inputsHash": "<sha256>" },
  "seed": { "usdc": 250, "costToRigUsd": 215, "sTotal": 6.2 },
  "createdBy": { "generator": "<git sha>", "ai": null }
}
```

What changes per template:

| Template | `universe` | `metric` | `aggregate` / `resolve` |
|---|---|---|---|
| `count_events` (M1, S2) | `pump_program_mints` | `event`, `enumerateVia`, `dedupe` | `count`; `>` line |
| `cohort_survival` (M2, S3) | `frozen_mints` + per-mint `canonicalPool`, `pRef`; `dedupe: "creator"` | `price: "canonical_pool_post_trade"`, `ref: {fromSec: 600, toSec: 1200}`, `twapSec: 1800`, `ratio: 0.5` | `count_survivors`; `>=` k |
| `duel_return` (M3, S1, S4) | `pyth_feeds` (2 legs, or 2 weighted baskets) + frozen `twapRef` per leg | `pyth: {sampleSec: 60, maxConfRatio: 0.02, maxInvalidShare: 0.2}`, `twapEndSec`, optional `weights`, `clip` | `return_diff`; `>` 0 |

A new template is added only when a new metric primitive is needed; everything else is a new spec.

---

## 6. Architecture and module split

```
packages/shared   spec schema (zod), canonical JSON + hash, types, metric primitives (TWAP, slot windows)
apps/indexer      PumpPortal listener (create, migration) → Helius verify; CompleteEvent + PumpSwap swap decoders
                  (pinned IDLs); Pyth recorder (1-min, signed updates); Postgres event log keyed by (slot, txIndex, ixPath)
apps/pricing      NegBin line model, cohort survival model, duel σ; seed sizing; backtest/PIT report
apps/generator    hourly scheduler: build spec → price → create+seed market (spec-hash ID + Memo); AI only for S1
apps/resolver     evaluate spec from finalized data, two-path check, evidence JSON → publish → resolve_market + Memo;
                  LP sweep; `verify <market>` CLI that re-runs from mainnet RPC
apps/web          Next.js: board, market page (live counter / tile grid / tug-of-war), trade, claim, evidence page,
                  Hedge on Phoenix panel; Solflare adapter first, burner wallet ("Try as guest") second
```

- **Hosting:** web on Vercel; indexer, generator and resolver as one Node process on a small VM (Luka's AWS) with Postgres (RDS or local). Must run unattended until Dec 15, with a Telegram alert if no market was created in 2 hours.
- **No Anchor program in v1.** A wrapper (PDA authority, OI caps, challenge window) is roadmap or a Day-5 stretch only if ahead.
- **Data sources:**

| Source | Use | Cost |
|---|---|---|
| Any Solana RPC: `getSignaturesForAddress(withdraw_authority)` + `getTransaction` | M1/M2 source of truth and 7-day backfill (~1,200 sigs/day) | Free; works on public RPC [V] |
| PumpPortal WS (`subscribeNewToken`, `subscribeMigration`) | Live triggers, UI counter | Free; processed commitment; not a source of truth |
| Helius (Developer plan, free 1 month for participants) | `getTransaction`, `getTransactionsForAddress` for pools, `transactionSubscribe`, Parsed Events scan, backfill | Free via hackathon |
| Pyth Hermes (API key) | 1-min prices + signed updates for the duel allowlist | Trial key; verify on Day 1 |
| Phoenix perp-api (public) | Hedge panel: mark price, funding | Free, no key [V] |
| Dune (UI) | Baseline cross-check, completeness audit query | Free UI |
| pm-AMM devnet (Spark mUSDC) | Markets, trades, claims | ≈0.028 SOL per market |

---

## 7. Demo (≤3 min) and recording plan

1. **0:00–0:12 Hook.** Solflare's Predict and Perps tabs and pump.fun's Predict tab all show sports and majors. "None of them lets you trade what Solana users trade all day: the trenches."
2. **0:12–0:35 The board.** Three live markets opened automatically in the last hour, each with "auto-generated 14:00:03 · spec 9f3a… · rules frozen". "Nobody typed these."
3. **0:35–0:55 Why this line.** Pulse card: "expected 29.1 = baseline 26.5 × regime 1.10 → opens at 47%". "Pool $250: forcing one extra graduation costs ~3 SOL, so the market is never bigger than the cost to rig it."
4. **0:55–1:25 Trade.** Connect Solflare (devnet) → buy OVER 100 mUSDC → price moves. A real graduation lands; counter ticks; price moves.
5. **1:25–1:50 Phoenix hedge.** FARTCOIN vs PUMP → buy YES → hedge panel with live Phoenix mark and funding → button opens Phoenix.
6. **1:50–2:30 Resolution (labelled cut to expiry).** Pulse resolves with the evidence page (slot range, clickable signatures). Split-screen terminal: `verify <market>` re-fetches from mainnet and prints the same count. Class of 14:00 grid settles: "7 ≥ 6 → RUN"; one red tile shows "wick ignored".
7. **2:30–2:45 Claim + guardrails.** Claim in Solflare. "Generator proposed 41 markets today: 12 listed, 29 rejected (thin pool, cost to rig below minimum)."
8. **2:45–3:00 Close.** "Trenches tab for Solflare · long-tail market factory for World · hedges and a Trench Index perp on Phoenix."

- Record on **Mon Dec 7** during active trench hours (14:00–20:00 UTC). Pre-create 2h cohorts and 24h markets on Dec 6 so several resolve during the session.
- Keep a labelled **replay mode** (resolver over a past window's real slots) as backup if the trenches are quiet.
- **Traction for the bounty:** from Dec 6, share the devnet link in trench chats and on X; Memo-tag every transaction; public stats page (markets, traders, volume, fees). Never count house trades as traction.

---

## 8. Risks and fallbacks

| Risk | Likelihood | Impact | Mitigation / fallback |
|---|---|---|---|
| Coding starts late (Cursor unavailable) | High | High | Start Day-1 spikes in Claude Code now; follow the cut line in §9. |
| pump.fun rotates `withdraw_authority` or changes the migration flow mid-week | Low–Med | High | Fingerprint Global at creation; fall back to a Helius Parsed Events scan of the pump program; say so in the evidence. |
| Pyth trial key unavailable or history-limited | Med | Med | Record live signed updates from Day 1 (no history needed). Fallback: replay of Pyth's on-chain price-update accounts on Solana; last resort: pump-native duel on two canonical PumpSwap pools (M2's engine). |
| Pump program upgrade mid-week breaks decoders | Med | High | Pin IDL commit, decode trailing fields leniently, monitor the program's last-deploy slot, pause markets 48 h after a change. |
| Spark upgrades the shared pm-AMM program | Low–Med | High | Pin SDK 0.2.0, vendor the IDL, daily 5-min smoke market, watch programdata deploy slot, contact @mathis_btc. |
| Quiet trenches during recording | Med | Med | Pre-created markets + replay mode; 1h windows instead of 15 min. |
| Devnet RPC throttling / SOL shortage | High | Med | Helius devnet endpoint; collect devnet SOL from Day 1; ask organisers. |
| Early-decided count rungs drain seed | Med | Low | Median line only for ≤6h; tiny seeds; it is play money on devnet. |
| Brand reads as "gambling on scams" to Solflare | Med | Med | Frame as "trench analytics you can trade"; play money; mention geofencing in roadmap. |
| A resolution bug (final, no void) | Low | High | Two-path check, dry run on 20 historical windows (CI), evidence published before signing. |

---

## 9. Schedule (from Thu Dec 3) and cut line

Times are Belgrade. "Spike" = throwaway script that proves one integration.

| Day | Goal | Done when |
|---|---|---|
| **Thu Dec 3** | Spikes + data plumbing | (1) Devnet script: create market at P0 with seed + Memo → swap → wait 5 min → resolve → claim → LP sweep; CU and SOL logged. (2) Decode `CompletePumpAmmMigrationEvent` and PumpSwap Buy/Sell from pinned IDLs (inner instructions) on real txs; confirm post-trade reserve semantics. (3) Count one past hour two ways (withdraw_authority history vs PumpPortal capture) and confirm they match. (4) Helius + OrbitFlare + Pyth keys requested. (5) Postgres schema; PumpPortal listener running 24/7; 7-day graduation backfill started. (6) Pyth recorder for the allowlist running as soon as the key arrives (M3 needs σ history and the reference window). |
| **Fri Dec 4** | M1 end to end, unattended | Hourly Pulse markets created by the generator with model lines, resolved by the resolver with published evidence; `verify` CLI matches. |
| **Sat Dec 5** | Web + M3 | Board, market page, trade, claim, evidence page; Solflare + burner wallet; Pyth recorder; duel generator + resolver; Phoenix hedge panel. Deployed devnet URL. |
| **Sun Dec 6** | M2 + pre-create | Pool swap replay, cohort survival model, tile grid; 24h ladder and 2h cohorts pre-created for Monday; traction push starts. |
| **Mon Dec 7** | Polish + record | Stretch S1 if on time; full dry run; record video 14:00–20:00 UTC; feature freeze 22:00. |
| **Tue Dec 8** | Ship | README, architecture diagram, cost-to-rig explainer, submission by **18:00 Belgrade** (4 h buffer). Generator keeps running to Dec 15. |

**Status, Thu Dec 3 ~13:20 Belgrade (Claude Code):**
- Done: (2) migration + CreatePool + Buy/Sell decoders on real txs, pre-trade reserve semantics confirmed; (3) one past hour counted on-chain and replayed twice with identical evidence hash (the PumpPortal diff for a full hour runs once the listener has covered one, i.e. after 14:03 UTC); (5) schema, listener 24/7, 7-day backfill running (recent ~30 h done, the rest via the slow archive RPC).
- Ahead of schedule: M1 pricing (NegBin + leave-one-out regime), spec builder, two-path resolver with evidence memo, `verify` CLI, generator/resolver/LP-sweep loop (dry-run OK), JSON API, and a first web board + market page with the guest wallet.
- Blocked: (1) the pm-AMM lifecycle spike and the live generator need devnet SOL on the authority `JAhjq5Lg3SU9sju8VoVhYWtTRf9bUNWbj3uAWkH4Y7F3` (RPC airdrop closed, faucet SOL drip paused). (4) keys need Luka. (6) waits for the Pyth key.

**Cut line if coding starts on Fri Dec 4 or later:** keep M1 + M3 + web; M2 becomes a resolved replay on the evidence page (no live market); drop all stretch. If coding starts Sat Dec 5: M1 + web only, M3 as a single hand-created market.

---

## 10. Decisions needed from Luka

1. **Start coding now in Claude Code, or wait for Cursor?** (Recommendation: start the Thu Dec 3 spikes here.)
2. **Mainnet pilot for bounty traction?** Default **no**: real-money memecoin markets are a legal question, and the main track (7–10× the bounty) doesn't need mainnet.
3. **Keep the name "Rug or Run"?** Default yes, with the "trench analytics you can trade" framing.
4. **Request keys:** Helius (Telegram @bradyowen), OrbitFlare (Discord ticket), Pyth trial. These need your email/accounts; agents can't do it.
5. **Update the internal brief** with the corrections in §1? Default yes, so build agents don't follow stale facts.

---

## 11. Live data sample (2026-12-02)

Read-only checks against mainnet (public RPC) and PumpPortal's free feed, done tonight.

- **pump.fun Global account** (`4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf`) [V]: initial virtual tokens 1.073B, initial virtual SOL 30, real tokens on the curve 793.1M, supply 1B, pool migration fee 0.015 SOL, `withdraw_authority` = `39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg`. This matches the curve parameters the agents used.
- **Graduations via `withdraw_authority`** [V]: the last 1,000 signatures span 03:27–21:59 UTC (18.5 h): 927 successful (50/h), 73 failed.
  - Sample of 24 successful txs: 14 created a PumpSwap pool, 10 were no-op `MigrateV2` ("Bonding curve already migrated").
  - Estimate: **≈ 29 real graduations/hour on average ≈ 700/day**, in line with August's ~660/day. Raw tx count by UTC hour ranged 20–84, so hour-of-day seasonality matters for the baseline (see the 10-minute cross-check below: ≈ 50/hour at the evening peak).
  - Migration logs are sometimes truncated, so decode inner instructions.
  - A fresh pool in the sample opened with ≈ 70.6 SOL and ≈ 199.3M tokens, and BOOST had ≈ 17.6 SOL set aside, matching the agents' numbers.
- **Phoenix perps on Solana memecoins** [V]: FARTCOIN, PUMP, kBONK (also SOL, JUP, HYPE, kPEPE). Not listed: WIF, POPCAT, PENGU, TRUMP.
- **Pyth feeds** [V]: WIF, BONK, POPCAT, FARTCOIN, PUMP, PENGU, SOL all have `Crypto.X/USD` feeds. Prices need an API key.
- **Market context** [V]: SOL $71.6; MC / 24h volume: PUMP $1.0B / $58M, BONK $187M / $24M, WIF $138M / $27M, FARTCOIN $84M / $8.3M, POPCAT $27M / $3.3M. The trenches are in a quiet phase, so expect thinner duel legs than the agents assumed.
- **PumpPortal 10-minute sample** (21:54–22:04 UTC) [V]: 95 new tokens (87 pump, 8 bonk) and 9 migration messages.
  - Cross-check of the same window on-chain: 15 successful `withdraw_authority` txs = 8 distinct mints with a new pool + 4 no-ops + 1 unreadable, with one mint appearing in two pool txs. **Dedupe by mint is required**, and PumpPortal's count (9) matched the on-chain count within one.
  - So the evening UTC peak runs at **≈ 50 graduations/hour** against a day average of ≈ 29/hour. Lines must come from the same-hour baseline, not a flat rate.
  - New tokens ≈ 570/hour (≈ 13.7k/day) if PumpPortal's create feed is complete, which would put the graduation rate around 5–9%, far above the brief's 0.2–1.8%. The rate is not used for any market, so this only matters for the pitch: quote our own measured counts, not rates.

### Day-1 build findings (2026-12-03)

- **v1 transactions are live on mainnet** [V]: `getTransaction` with `maxSupportedTransactionVersion: 0` fails on some migration txs ("Transaction version (1) is not supported"). Use `1`. The JSON fields we read (`accountKeys`, `innerInstructions`, `loadedAddresses`) have the same shape.
- **One hour counted on-chain** (10:00–11:00 UTC) [V]: 35 `withdraw_authority` txs = 20 migrations + 12 no-ops + 2 failed + 1 no-op bundled with a PumpSwap buy. 20 distinct mints, every one with a `CreatePoolEvent`. Classification now looks only at inner ixs under pump's own top-level ix, so bundled txs count as no-ops.
- **SOL quote is the default pubkey** [V]: pump events report SOL-quoted curves with `quote_mint = 11111111111111111111111111111111`, not WSOL. Other quotes exist: in that hour 18 SOL, 1 PUMP-quoted, 1 quoted in another pump token.
- **Mayhem is large** [V]: 11 of 20 graduations in that hour were mayhem tokens; 8 of 23 fresh creates were mayhem. The decoder matches PumpPortal's flag 23/23. Excluding mayhem would cut M1 counts roughly in half, so the M1 universe needs a decision on the 7-day data (see §10).
- **Creator** [V]: PumpPortal's `traderPublicKey` (tx signer) differs from the bonding curve's `creator` in 6 of 23 creates. M2's "one mint per creator" uses the on-chain `creator`.
- **PumpSwap Buy/Sell reserves are pre-trade** [V]: `pool_base/quote_token_reserves` matched the pool vaults' pre-trade balances 5/5 and post-trade 0/5. M2 keeps using vault `postTokenBalances` for the post-trade price (§4).
- **Devnet SOL** [V]: the RPC airdrop is closed (410), and the pm-AMM faucet skipped its SOL drip ("solSkipped":"reserve") for both builder and player roles. So burner wallets cannot count on faucet SOL: the app needs a sponsor that tops up burners from our treasury (the spike already does this).
- **SDK + web3.js** [V]: `@solana/web3.js` latest is 3.x; `@pm-amm/sdk@0.2.0` needs 1.x. Pinned `^1.98.4` (one copy, 1.99.0).

---

## 12. Corrections to apply to the internal brief

- §1 submission: "at least one link; pm-AMM jury wants a deployed devnet URL with burner wallets".
- §2 / §4 / §6: pm-AMM = `sparkfun-labs/pm-amm`, program `GV1F…`, SDK `@pm-amm/sdk@0.2.0`; supports binary + groups; no early resolution, halt or void; 2% fee.
- §3 principle 4: "sustained" = N consecutive 1-minute TWAP bars, never point samples; holders and liquidity are creation-time filters only.
- §3 principle 6: "capped" not "resistant"; seed D = min(cap, 0.2·c·s_total); OI caps need a wrapper (roadmap).
- §4 example spec: universe = pump program mints + canonical pool only; drop `pumpswap` as a source; drop `minLiquidityUsd`/`minHolders` from resolution.
- §4 pricing: drop the level-duel formula; add the Itô term to any lognormal threshold formula.
- §5: B1 example → growth duel on Phoenix-listed legs; D → cohort survival; E → roadmap.

---

## 13. Sources

- Hackathon page: https://hackathons.solana.com/hackathons/perps-and-prediction-markets (fetched 2026-12-02)
- pm-AMM kit: https://predict-pm-amm.dev/hackathon.md ; docs https://predict-pm-amm.dev/
- pm-AMM source: https://github.com/sparkfun-labs/pm-amm (commit `d5b407b`, 2026-10-15): `instructions/swap.rs`, `resolve_market.rs`, `initialize_market.rs`
- SDK: https://www.npmjs.com/package/@pm-amm/sdk (latest 0.2.0)
- Pyth API key change: https://docs.pyth.network/price-feeds/use-historical-price-data ; feed list via `hermes.pyth.network/v2/price_feeds` (public)
- Phoenix public API: `perp-api.phoenix.trade/v1/market/{SYMBOL}/mark-price`, `/v1/funding/{SYMBOL}/rates`; guide https://www.quicknode.com/guides/solana-development/3rd-party-integrations/build-a-real-time-perps-dashboard-with-phoenix-api
- Prices: CoinGecko simple price API, 2026-12-02 21:55 UTC
- Graduation history context: https://theblock.co/post/409815/pump-fun-token-graduation-rate-jumps-boost-changes-launch-incentives ; https://www.dextools.io/news/pump-fun-graduation-collapse-solana-fees-2026
- The six design reviews kept their own source lists (internal working notes).
