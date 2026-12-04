## Agent: Quant / market design (Agent 3)

> Main conclusion: open every market at the predictive median, so it opens at about 0.50. Resolve on end-of-window values, not on "touched at any time". Size liquidity with **L0 ≤ κ·c·s_1**, where c is the dollar cost to move the resolving metric by one unit and s_1 is that metric's diffusion per square-root hour.
>
> Under the dynamic pm-AMM, manipulation through the pool is unprofitable at every moment exactly when `L_t ≤ c·s_rem(t)`. Both sides of that inequality shrink as √(T−t), so the √(T−t) liquidity schedule is precisely the schedule that keeps the manipulation incentive constant over the market's life. That is our pitch for the PREDICT bounty.
>
> All dollar figures below are order-of-magnitude placeholders. The red team (Agent 2) and the data engineer (Agent 4) should calibrate them on live data.

### Critique of existing families
- A: This is the best family to build, but for different reasons than the brief gives.
  - **pm-AMM fit:** a count accumulated over a window has a European payoff (it is settled only by the value at the end). The live probability `P_t = P(N_T > line | N_t)` diffuses the way the pm-AMM's Gaussian score assumes, because Poisson increments look Brownian. The √(T−t) schedule matches as long as the window's expected count satisfies μ ≲ 1/CV_struct² (about 40–45 events at CV 0.15).
  - **Above that size** (e.g. 24h of raw graduations, about 660), uncertainty about the rate or regime dominates. That variance scales as (T−t)², not (T−t), so information arrives early in the window and the pool over-provides liquidity early. Prefer 1–6h windows; a 24h window works as the ladder flagship.
  - **Problems:**
    1. "Near-unmanipulable" is true only for the bulk of the distribution. At the margin, one manufactured unit flips a close market. August 2026 data: 49.9% of graduations bonded at minute 0 and 72% within 5 minutes, so the raw count mostly measures bundler throughput. A bundler can move one of its own bonds across the close almost for free.
    2. Launch counts are dead: one fake launch costs about $1–3, so a launch-count market can safely hold almost nothing.
    3. "Tokens holding ≥$1M for 1h" has a tiny event rate (s_1 < 1 per √h), and its c is just fees on capital the attacker gets back, so its safe pool is under $1k.
    4. The 7-day same-hour baseline alone is far too slow. Aug 1–10 averaged 524 graduations/day and Aug 24–27 averaged 948 (+81%). The regime factor is the model, not a tweak.
  - **Keep:** an organic-filtered graduation count with a negative-binomial quantile ladder (idea 1).
- B1: As written ("higher MC on Sunday"), the level duel is broken for pricing.
  - **The example opens near 1.00:** for WIF vs POPCAT, ln(MC_A/MC_B) ≈ 1–1.6 while σ_ratio·√T ≈ 0.05–0.15 for a day to a week. So P0 = Φ(ln(MC_A/MC_B)/(σ_r√T)) ≈ 1.00, and the market is dead on arrival.
  - **Fix:** reframe it as a **growth duel**: compare log-returns from a frozen reference median to the end-of-window median.
    - It opens at 0.50 by symmetry, so σ only sizes L0.
    - The log-ratio of two liquid tokens is the closest thing in crypto to the pm-AMM's Gaussian score. Paradigm's own example of a good fit is "asset above strike".
    - When both legs are SOL-quoted, the SOL/USD factor cancels in r_A − r_B, so no USD oracle is needed.
  - **Manipulation:** this family has the highest c·s_1 of all, because legs with CEX listings are anchored by arbitrage. "Whale of one side" is a sizing problem (L0 = κ·c·s_1), not a design flaw. The real vector is the free band below the arbitrage threshold (about 0.3–0.5%), so trading must halt before the final averaging window.
- B2: This is the worst pm-AMM fit of the set, on three counts:
  1. **Rare event:** the base rate of a vamp reaching 50% of its original is low single-digit percent. P0 then sits far from 0.5, where the pm-AMM concentrates liquidity, and at P0 = 0.05 only about 6% of an LP deposit is actual pool liquidity; the rest is a directional bag the LP holds.
  2. **American (touch) payoff:** the market can be decided mid-life, while L_t is still large. Paradigm states that surprise events do not fit.
  3. **Thin, insider-owned underlying:** the vamp dev owns most of the float, so c ≈ round-trip fees on capital the dev gets back.
  - **Salvage:** only as a European ratio market (end-of-window ratio) with a line at the cohort median and a hard pool cap of a few hundred dollars (idea 7).
- C: Good fit, and the right place for AI: the AI proposes membership and the baskets are frozen at creation. The payoff is European (spread of two baskets' log-returns), and P0 = 0.5 by symmetry.
  - **Weighting decides everything.** Cap-weighting collapses into a one-token duel; equal weighting hands the outcome to the thinnest member.
  - **Fix:** √MC weights capped at 0.30, with member log-returns clipped at ±ln 3.
  - **Net effect on sizing:** diversification lowers σ_spread (to about 0.6–0.9× a single duel's), which lowers s_1. But the weight cap raises the basket's manipulation cost, c_basket = min_i(c_i/w_i), by at least 3.3×. The safe L0 ends up comparable to a duel.
  - σ needs a back-cast spread series: today's frozen weights applied to the last 7 days of member prices.
- D: Weakest as specified, because "top new token" can be fixed in two ways and both have problems.
  - **Fixed ex-ante** (a frozen mint): this is a single fresh token whose MC is cheap to fake, since one actor can own the float and pool liquidity is the attacker's own capital (c ≈ fee × capital).
  - **Fixed ex-post** (the max over the week's cohort): this becomes an extreme-value problem, with a Pareto/Fréchet tail whose tail index α is estimated with the Hill estimator.
  - **"Hold MC > X for 6h" at any time is American:** it can resolve on Wednesday while the pool is full, and off-chain resolver latency lets snipers buy at stale prices before the halt.
  - **The brief's driftless lognormal is badly biased here:** for a fresh token over a day, σ²T/2 ≈ 1, so the formula overstates P(MC_T > K) heavily.
  - **Keep:** only the European ex-post variant (idea 6), as ROADMAP.
- E: Cut for the hackathon, for four reasons:
  1. The insider controls both directions: self-bonding costs about $0.5–1.5k, and not launching or not bonding is free.
  2. Base rates (about 1.8% bond rate) put P0 outside a listable band for all but elite devs.
  3. The payoff is American (bond happens at an unpredictable time).
  4. Dev identity is unstable (devs rotate fresh wallets).
  - Even a "tiny capped version" has a safe pool of about 0 under the L0 rule, because c is tiny and the insider's information drives the effective s to 0.
  - The commitment-market idea is the only coherent version, because there the insider's stake is the product. ROADMAP.

### Market ideas (ranked)

#### 1. Trench Pulse: organic graduations over/under (ladder)
- Question shown to users: "Organic pump.fun graduations in the next 6h: over 45.5?" (ladder rungs 38.5 / 45.5 / 53.5)
- Family: A
- Universe: every mint created by the pump.fun program whose bonding curve completes (complete/migrate event) inside the window. A graduation counts as **organic** iff both hold:
  - (a) completion blockTime − creation blockTime ≥ 300 s;
  - (b) at least 50 distinct buyer wallets bought on the curve before completion, each buying ≥ 0.05 SOL.
  - A raw variant (no filter) is allowed only for the 24h flagship. Filter parameters are frozen in the spec.
- Metric + resolution rule:
  - N = number of qualifying completion events whose slot ∈ [S_start, S_end). S_x is the first slot with blockTime ≥ x.
  - YES ("over") iff N > line. Lines are always k + 0.5, so ties are impossible.
  - Evidence = list of (mint, create sig/slot, completion sig/slot, buyer count).
- Window / duration: 1h (demo; single median line), 6h (core; 3 rungs), 24h (flagship; 3 rungs). Markets are created on the hour, and trading halts at T − max(2 min, 3% of duration).
- Line / opening price:
  - **Baseline:** `b(h)` = trimmed mean (drop min and max) of the organic count in the same UTC hour over the last 7 days. `E_win = Σ_{h∈window} b(h)`, with partial hours pro-rated.
  - **Regime factor** (Gamma-Poisson shrinkage):
    - `m̂ = (a0 + N_obs) / (a0 + E_obs)`, where `N_obs = Σ w_i·n_i` and `E_obs = Σ w_i·b_i` over the last 48h, with weights `w_i = 2^(−age_i / 3h)`.
    - Prior strength `a0 = 1/CV_prior² ≈ 11` (CV_prior = 0.30). Clip `m̂ ∈ [1/3, 3]`.
    - This is the brief's "actual vs expected over 6h", but it neither overreacts on rare events nor ignores large counts.
  - **Predictive distribution:** `N ~ NegBin(mean μ = m̂·E_win, Var = μ + μ²·(CV_struct² + 1/(a0 + N_obs)))`.
    - Defaults: `CV_struct = 0.10` (1h) and `0.15` (6h, 24h).
    - Re-fit CV_struct by backtest until the PIT histogram (realized-quantile histogram) over the last 30 days of hourly creation times is flat.
  - **Lines:** `line_q = round_grid(F⁻¹(q)) + 0.5` for `q ∈ {0.25, 0.5, 0.75}`.
    - Rounding grid: 1 if μ < 50, 5 if μ < 500, otherwise 10.
    - Use a single median rung if the IQR is under 6 events.
    - Opening price `P_over = 1 − F(⌊line⌋)` (≈ 0.75 / 0.50 / 0.25). List a rung only if `P ∈ [0.2, 0.8]`.
  - **Worked example** at the Aug-2026 rate (organic ≈ 28% of ≈ 660/day ≈ 7.7/h):
    - 6h: μ ≈ 46, sd ≈ 11.4, lines 38.5 / 45.5 / 53.5.
    - 1h: μ ≈ 7.7, sd ≈ 3.1, single line at 7.5.
  - **L0 (universal rule, reused by every idea below):** `L0 = min(L_budget, L_manip)`, with:
    - `L_budget = B / (φ(z0)·√T)`, where B is the treasury budget for the opening pool value;
    - `L_manip = κ·c·s_1`, with κ = 0.5;
    - c = dollar cost to move the resolving metric by one unit;
    - s_1 = the metric's late-window diffusion per √hour. Here `s_1 = √λ_hour ≈ 2.8`.
  - **Derivation:**
    - A trader who plans to manipulate holds Q payout. Their option value is `f·Q²/(2c)`, where `f = φ(z)/s_rem` is the predictive density at the line.
    - Buying Q costs them pm-AMM slippage of `φ(z)·Q²/(2·L_t)`.
    - φ(z) cancels, so pool-side manipulation is unprofitable iff `L_t ≤ c·s_rem(t)`, whatever the price.
    - With `L_t = L0·√(T−t)` and a diffusive metric (`s_rem = s_1·√(T−t)`), the condition no longer depends on time: `L0 ≤ c·s_1`.
    - Equivalently, the opening pool value `V0 = L0·√T·φ(z0) ≤ 0.2·c·s_total` at κ = 0.5. In words: the pool holds at most 20% of what it costs to move the metric by one standard deviation.
  - **Numbers here:** c ≈ $1k, so L0 ≈ $1.4k/√h and V0 ≈ $560 (1h), $1.4k (6h), $2.7k (24h).
  - **Units:** the time unit must match the program: `L0_sec = L0_hour/60`, `L0_day = L0_hour·√24`.
  - **Second cap, for peer-to-peer flow** (needs a thin wrapper around minting): `OI_max = 5·ε·c·s_total` with ε = 0.05, i.e. about $3k for the 6h market (c = $1k, s_total ≈ 11.4). Here s_total is the full predictive sd at creation.
  - Pricing notes: the 24h flagship uses μ ≈ 46·4. The market's information arrives early in the window there (μ > 1/CV²), so keep L0 from the rule above but expect higher LVR (the pool's loss to better-informed traders) early in the window.
    - Show a live "model fair value" next to the AMM price, display only: `P_t = 1 − F(⌊line⌋ − N_t | μ_rem, Var_rem)`.
    - Never run a protocol bot that trades its own pool toward model value; it would just pay LVR to itself.
- Manipulation vectors + estimated cost to manipulate:
  - **Manufacture an organic graduation:** 50 sybil wallets bond a curve over ≥ 5 min, then dump about 79% of supply into the fresh pool. Net loss ≈ 20–25% of the curve's SOL plus fees ≈ $0.5–1.5k at the August median bond MC of about $30k. Agent 2 should verify this against current curve parameters.
  - **Suppression:** delay your own bonds past the close. This is free for bundlers, but the 5-min/50-buyer filter already excludes most bundled bonds.
  - **Bound:** flipping a close 6h market costs at least c ≈ $1k, while the extractable pool value is at most about $1.4k and shrinks as √(T−t).
  - **Raw-count variant:** c ≈ $0.25k (a bundler moving a bond across the close), so its V0 cap is about 2× lower: about $1.3k for 24h.
- Insider risk: medium-low.
  - Pump.fun can change curve or fee parameters, which is a regime break.
  - Large bundlers know their own pipeline.
  - Mitigations: the generator pauses count markets for 48h after any pump program upgrade or global-config account change, then rebuilds the baseline from post-break data only. No "void" outcome, which keeps the pm-AMM binary and the build small.
- Data needed + likely source:
  - Live counts and the UI ticker: PumpPortal WebSocket (create/trade/migration events).
  - Deterministic evidence: Helius (signatures on the pump program, or enhanced transactions/webhooks).
  - Buyer count per graduated mint: Helius backfill of curve trades. Cheap, at about 660 mints/day.
  - 30-day backtest and calibration: Dune.
- Demo appeal (1–5): 4. A live ticking counter against three lines, and the 1h market resolves on camera.
- Build effort (S / M / L): M (S without the organic filter)
- Verdict: BUILD

#### 2. Growth Duel (relative performance, median-of-minutes)
- Question shown to users: "Will $WIF outperform $BONK from now to Sunday 20:00 UTC?"
- Family: B1 (reframed from level to growth)
- Universe: two mints frozen at creation, each with the top-3 pools by liquidity frozen in the spec.
  - **Leg filters:** MC ≥ $50M, combined liquidity of the top-3 pools ≥ $1M, age ≥ 30 days, ≥ 10k holders, and ≥ 90% non-empty 5-min bars over 7 days.
  - **Pair filters:** 7-day correlation of 1h returns ≥ 0.4, and σ_A/σ_B ∈ [0.67, 1.5] so the fight is fair.
  - The AI may propose pairs; the pricing engine gates them.
- Metric + resolution rule:
  - **Price index per leg:** liquidity-weighted median of 1-min VWAPs across the frozen pools, in SOL. Use price, not MC, so supply changes are irrelevant.
  - `M_ref` = median over [t0 − 60m, t0). It is published in the spec at creation, with its evidence.
  - `M_end` = median over [T − W, T).
  - `r_i = ln(M_end_i / M_ref_i)`. YES iff r_A − r_B > 0.
- Window / duration: 24h daily close at 20:00 UTC (W = 60 min); weekly, Sunday 20:00 UTC (W = 60 min); 4h (W = 20 min); and a 1h demo duel (W = 10 min) with a small L0.
- Line / opening price:
  - `d0 = ln(S_A/M_ref_A) − ln(S_B/M_ref_B)`, where S = median of the last 5 one-minute prices at creation.
  - `τ = (T − W − t0) + W/3` hours. The W/3 term is the variance of an average over the final window.
  - `P0 = Φ((d0 − (σ_A² − σ_B²)·τ/2) / (σ_AB·√τ))`. This is ≈ 0.50 when the market is created right after its reference window. The Itô term is negligible for majors and matters for mid caps.
  - List only if `P0 ∈ [0.35, 0.65]`. Jitter creation time by ±10 min.
  - **σ estimation:**
    - Estimate on the log-ratio series directly, not from σ_A, σ_B and ρ.
    - Use overlapping returns at Δ = clamp(T/24, 5 min, 1 h), an EWMA (exponentially weighted moving average) with half-life max(T, 24h), and a 7-day lookback.
    - Use `σ_price = 1.2·max(σ_EWMA, σ_7d)` for P0; this shrinks it toward 0.5.
    - Use `σ_L0 = min(σ_EWMA, σ_7d)` for L0; a lower σ is the conservative choice against manipulation.
    - Typical majors: σ_AB ≈ 0.8–1.3% per √h.
  - **L0:** `L0 = min(B/(φ(z0)·√T), 0.5·c_AB·σ_L0)` with `c_AB = min(c_A, c_B)`. Here c_i = dollars needed to hold the leg's median price displaced by one log unit for W/2.
    - Rough values: CEX-listed majors $1–5M per log unit ($10–50k per 1%); DEX-only mid caps $0.2–1M.
    - Result for majors: L0 ≈ $5–25k/√h. Default $5k/√h, giving V0 ≈ $2k (1h) and $9.8k (24h).
  - **AMM settings:**
    - Set the AMM expiry parameter to `T_amm = T − 2W/3`, so the remaining liquidity matches the remaining variance.
    - Halt trading at `T − W − 5 min`.
    - OI cap ≈ `5·ε·c_AB·σ√τ` ≈ $13–40k for 24h.
  - Pricing notes: this is the cleanest Gaussian-score market we have; the pm-AMM's LVR guarantees apply almost literally.
- Manipulation vectors + estimated cost to manipulate:
  - **Pump or dump one leg** across its frozen pools for at least W/2.
    - Within the arbitrage band (about 0.3–0.5%), this is nearly free.
    - At the halt, `s_rem = σ·√(W/3 + 5m) ≈ 0.7%` for W = 60m, so the band can flip a close market. But extraction is bounded by the pool value at the halt, about √((W/3 + 5m)/T) ≈ 13% of V0 for a 24h duel.
    - Beyond the band, CEX arbitrage makes each extra 1% cost $10–50k on majors.
  - **Reference-window manipulation:** blunted, because the reference is a 60-min median and creation time is jittered.
- Insider risk: low; no single actor controls either leg. Exclude legs with scheduled unlocks, burns or listing announcements in the window, and legs whose top-10 non-exchange, non-pool holders hold more than 40%.
- Data needed + likely source:
  - Pricing side (σ, pair selection, filters): Birdeye or Solana Tracker OHLCV. Non-determinism is acceptable here.
  - Resolver: Helius RPC swap logs on the frozen pools, which is deterministic.
  - No USD oracle needed when both legs are SOL-quoted.
- Demo appeal (1–5): 5
- Build effort (S / M / L): S
- Verdict: BUILD

#### 3. Narrative Basket Race
- Question shown to users: "Will the AI-agent basket outgrow the Dog basket by Friday 20:00 UTC?"
- Family: C
- Universe: two frozen lists of 3–6 mints each, proposed by the AI at creation from narrative tags. No mint may appear in both baskets.
  - **Member filters:** MC ≥ $10M, liquidity ≥ $300k, age ≥ 14 days, ≥ 3k holders, and top-10 non-pool holders ≤ 40%.
  - **Weights:** `w_i ∝ √MC_i` at creation, each capped at 0.30 and renormalized. Weights are frozen in the spec.
- Metric + resolution rule:
  - `R_k = Σ_i w_i·clip(r_i, −ln 3, +ln 3)`, with r_i defined as in idea 2 (median-of-minutes, frozen pools, SOL terms).
  - YES iff R_AI > R_Dog.
- Window / duration: 24h and 72h, with W = 60 min. Trading halts at T − W − 5 min, and T_amm = T − 2W/3.
- Line / opening price:
  - `P0 = Φ(d0_spread / (σ_spread·√τ))`, where d0_spread is the spread's drift since the reference window.
  - σ_spread comes from a back-cast series: frozen weights × the last 7 days of member prices, with the same estimators as idea 2. Expect about 0.6–0.9× a single duel's σ.
  - List only if P0 ∈ [0.35, 0.65].
  - **L0:** `L0 = min(B/(φ(z0)·√T), 0.5·c_basket·σ_spread_L0)` with `c_basket = min_i(c_i / w_i)`.
- Manipulation vectors + estimated cost to manipulate:
  - Pump the member with the cheapest c_i/w_i.
  - The weight cap means moving the basket by Δ requires moving that member by at least 3.3·Δ.
  - Clipping caps any single member's influence at w_max·ln 3 ≈ 0.33 log-units.
  - With $10M-plus members, flipping a close basket costs about $5–20k beyond the free arbitrage band.
- Insider risk: low to medium.
  - The AI's membership choice could be steered if its inputs are attacker-influenced (e.g. narrative spam on X).
  - Mitigations: membership is frozen; the pricing engine, not the AI, applies the member filters; and a member's dev wallets must not hold more than 10%.
- Data needed + likely source: the same as idea 2, plus narrative tags (Birdeye or Solana Tracker categories, or an AI classification at creation, stored in the spec).
- Demo appeal (1–5): 4
- Build effort (S / M / L): S once the duel exists (a duel is a basket of one per side); M otherwise
- Verdict: BUILD

#### 4. Fee Pulse: protocol fees over/under (SOL)
- Question shown to users: "Will pump.fun take more than 4,800 SOL in protocol fees in the next 24h?"
- Family: NEW (an "ecosystem heat" metric in the A spirit)
- Universe: all SOL and wSOL received by the frozen set of pump.fun and PumpSwap **protocol** fee-recipient accounts, read from the global config accounts at creation. Creator fees and LP fees are excluded, because an attacker can recycle those to themselves.
- Metric + resolution rule: F = total lamports received by the frozen recipient set in [S_start, S_end), divided by 1e9. YES iff F > line.
- Window / duration: 6h and 24h. Trading halts at T − 3% of duration.
- Line / opening price:
  - Same baseline × regime structure as idea 1, applied to hourly fees. The regime factor needs no shrinkage at these flow sizes; clip it to [1/3, 3].
  - `ln F ~ N(ln(m̂·E_win) − s²/2, s²)`. Default s = 0.25 (6h) and 0.20 (24h), backtest-calibrated.
  - Line = round(median) → P0 = 0.50. The 24h market can carry the 25/50/75 ladder.
  - **L0:** `L0 = 0.5·c·s_1` with c = 1 (one SOL of metric costs exactly one SOL of fees). s_1 = sd of hourly fees around baseline, e.g. about 70 SOL per √h if hourly fees average about 200 SOL.
  - That gives L0 ≈ 35 SOL-units/√h and V0(24h) ≈ 69 SOL (≈ $10k at $150/SOL), about 3–4× what a graduation market can safely hold.
- Manipulation vectors + estimated cost to manipulate:
  - The only way to add a unit of metric is to pay it: wash trading costs at least the protocol fee itself, a 1:1 cost floor that cannot be undercut.
  - The real risk is pump.fun changing fee rates mid-window. This matters because its fees are already dynamic (tiered by market cap).
- Insider risk: medium. The pump.fun team controls fee parameters and promotions. Apply the same 48h listing pause after config changes as in idea 1.
- Data needed + likely source: Helius webhooks or `getSignaturesForAddress` on a handful of fee-recipient accounts. This is trivially deterministic and is the easiest data path of all ideas. Use Dune for the baseline backfill.
- Demo appeal (1–5): 2 (but it is the best "manipulation-proof by construction" slide for judges)
- Build effort (S / M / L): S
- Verdict: MAYBE (fourth template if day 5 has slack)

#### 5. Runner Club count (sustained-MC events)
- Question shown to users: "How many new tokens will hold ≥ $500k MC for a full hour in the next 24h? Over 9.5?"
- Family: A
- Universe: pump.fun mints created in the window or in the 72h before it. Each mint counts at most once.
  - **Distribution filters**, checked at the end of the qualifying hour:
    - liquidity (quote side) ≥ 0.1·X;
    - ≥ 300 holders with ≥ $10 each;
    - top-10 non-pool holders ≤ 35% of supply.
- Metric + resolution rule:
  - A mint qualifies if there is a 60-min interval inside the window where every 1-min close MC ≥ X. MC = fixed total supply × SOL price × the frozen SOL/USDC pool median.
  - The distribution filters must hold at the end of that interval.
  - YES iff count > line.
- Window / duration: 24h and 48h.
- Line / opening price:
  - Pick X from the grid {$250k, $500k, $1M, $2M}: the largest X whose expected count over the window is ≥ 8. This keeps the count resolution meaningful, and the condition threshold also comes from the model, not a constant.
  - Then use the same negative-binomial engine as idea 1, with CV_struct = 0.25 and a single half-integer median line, so P0 ≈ 0.5.
  - **L0:** `0.5·c·s_1`, with c ≈ $1–3k and s_1 ≈ √0.33 ≈ 0.58 per √h. That gives L0 ≈ $0.3–0.9k/√h and V0(24h) ≈ $0.6–1.7k.
- Manipulation vectors + estimated cost to manipulate:
  - **Fake a qualifying runner:** buy the whole curve, then push the fresh pool from the bond MC (about $30k) to X.
    - Capital needed ≈ R_bond·(√(X/MC_bond) − 1), where R_bond is the pool's quote reserve at migration. For $500k, that is about $20k on top of the curve cost.
    - Nearly all of it is recoverable. The real cost is fees, plus about 300 sybil holders (≈ $3k locked), plus sells absorbed while holding the price: ≈ $1–3k per fake.
  - The liquidity and holder filters are capital lockup, not cost.
- Insider risk: medium. Launch groups and KOL syndicates coordinate runs, and they know their own schedule.
- Data needed + likely source:
  - Discovery of candidates: Solana Tracker or Birdeye.
  - Deterministic resolver: Helius swaps on each candidate's pool.
  - **Holder counts at a historical slot are not reproducible from standard RPC.** The resolver must rebuild balances from transfer history; Agent 4 should cost this.
- Demo appeal (1–5): 5
- Build effort (S / M / L): L (holder snapshots)
- Verdict: MAYBE (good story; the honest safe pool is under $2k)

#### 6. Biggest Launch of the Week (extreme value, European)
- Question shown to users: "At Sunday 20:00 UTC, will this week's biggest new launch be worth ≥ $10M (6h median MC)?"
- Family: D (reframed ex-post, ecosystem-wide)
- Universe: pump.fun mints created in [Mon 00:00, Sun 14:00) UTC that pass the distribution filters from idea 5 (≥ 1,000 holders with ≥ $10 each; liquidity ≥ 5% of MC).
- Metric + resolution rule: M* = the maximum over the universe of each mint's median 1-min MC over [T − 6h, T). YES iff M* ≥ line.
- Window / duration: weekly. Trading halts at T − 6h, and T_amm = T − 4h.
- Line / opening price:
  - Fréchet extreme-value model: `P(M* < x) = exp(−n_eff·(x/x_min)^(−α))`.
    - n_eff = the expected number of week-cohort tokens above x_min = $1M at the close, from the last 4 weeks, scaled by the regime factor m̂.
    - α = the Hill estimate on all cohort MCs above x_min over the last 4 weeks. Expect α ≈ 1 (Zipf-like).
  - Median line: `x_med = x_min·(n_eff / ln 2)^(1/α)`, rounded to the {1, 2, 5}·10^k grid; P0 comes from the Fréchet CDF.
  - Example: n_eff = 6 and α = 1 give x_med ≈ $8.7M; the rounded line $10M opens at P0 = 1 − e^(−0.6) ≈ 0.45.
  - List only if P0 ∈ [0.3, 0.7].
- Manipulation vectors + estimated cost to manipulate:
  - **Self-controlled token held at ≥ x for 6h:** about $90k+ of mostly recoverable capital (pool push from bond MC), plus sybils that pass the distribution filters. The effective cost is about $5–10k, and one fake token flips the whole market.
  - So cap the opening pool value V0 ≤ 0.25·C* ≈ $1.5–2.5k, where C* is the cost to flip the outcome.
- Insider risk: medium-high. Launch syndicates know their own pipeline.
- Data needed + likely source: Solana Tracker or Birdeye for top-MC new tokens; Helius pool swaps; holder reconstruction (same issue as idea 5); Dune for 4 weeks of cohort tails.
- Demo appeal (1–5): 5
- Build effort (S / M / L): L
- Verdict: ROADMAP

#### 7. Vamp Ratio (European, cohort-median line)
- Question shown to users: "Will $VAMP's 30-min median MC at 20:00 UTC be at least 8% of $ORIG's?"
- Family: B2
- Universe: one fixed pair (original, vamp), frozen at creation. The AI or a heuristic proposes it: ticker or name similarity, created within 72h of the original's breakout.
  - **Vamp filters:** bonded, liquidity ≥ $50k, ≥ 300 holders, and the dev plus bundle cluster holds ≤ 20%.
- Metric + resolution rule: `ρ_T = M_vamp / M_orig`, using medians over [T − 30m, T). YES iff ρ_T ≥ k*.
- Window / duration: 12–24h. Trading halts at T − 35 min.
- Line / opening price:
  - Model ln ρ as a drifted Brownian motion with cohort drift μ_v and volatility σ_v, both fitted on at least 50 past vamp pairs. μ_v is expected to be strongly negative, since vamps mostly fade.
  - `ln k* = ln ρ_0 + μ_v·τ`, which makes P0 = 0.5 by construction.
  - **L0:** set by the universal rule, but hard-capped so that V0 ≤ $300.
- Manipulation vectors + estimated cost to manipulate:
  - The vamp dev controls the float and thin pools. Doubling the vamp's MC costs about $1–2k (fees plus absorbed sells); dumping it is free.
  - C* is small, so the pool must be tiny.
- Insider risk: high. The vamp dev is the insider by definition.
- Data needed + likely source: PumpPortal (new mints and metadata) plus AI pair detection at creation; Helius swaps for both legs; a back-catalog of vamp pairs from Dune for μ_v and σ_v.
- Demo appeal (1–5): 5
- Build effort (S / M / L): M
- Verdict: MAYBE (only as a labeled "degen tier" with a $300 pool cap; never as the flagship)

#### 8. Dev Bond (single-dev launch outcome)
- Question shown to users: "Will dev 7xKq...'s next launch bond within 6h of creation?"
- Family: E
- Universe: the next mint created by the frozen deployer wallet (or a frozen wallet cluster) within 72h of market creation. If no launch happens, the market resolves NO.
- Metric + resolution rule: YES iff that mint's bonding curve completes within 6h of its creation slot.
- Window / duration: up to 78h.
- Line / opening price:
  - Beta-Binomial bond rate: `p̂ = (bonds + α0) / (launches + α0 + β0)`. The prior is centered on the population rate of 1.8% with strength 20, so `α0 = 0.36` and `β0 = 19.64`.
  - Multiply by P(launch within 72h), from the dev's launch cadence.
  - List only if P0 ∈ [0.2, 0.8], which in practice means elite devs only.
- Manipulation vectors + estimated cost to manipulate: self-bonding costs about $0.5–1.5k, and not launching is free. Both directions are under insider control, so the safe L0 is effectively 0.
- Insider risk: extreme. The dev decides the outcome.
- Data needed + likely source: Helius / PumpPortal deployer history, wallet clustering (funding graph), and DevScan or MadeOnSol-style scores.
- Demo appeal (1–5): 4
- Build effort (S / M / L): M
- Verdict: ROADMAP. The coherent future version is a dev-commitment market, where the dev's own YES stake is the trust signal.

### My top 3 for the hackathon
1. **Trench Pulse: organic graduation ladder (idea 1)**
   - It is the flagship ecosystem market. Its live probability diffuses like the pm-AMM's Gaussian score, so the dynamic pool fits it properly.
   - The 1h version resolves on camera.
   - It showcases the full pricing stack: seasonal baseline, Gamma-Poisson regime factor, negative-binomial quantile ladder, PIT calibration chart, and an L0 derived from manipulation cost.
   - It needs only one resolver primitive (count events in a slot range).
2. **Growth Duel (idea 2)**
   - It is the best fit to pm-AMM theory (log-ratio ≈ Brownian), opens at 0.50 by symmetry, and has the highest manipulation cost per unit of uncertainty.
   - It needs no USD oracle (SOL cancels).
   - It is S effort: two tokens, frozen pools, and a median of minute prices.
   - Hourly duels give a fast "wow" loop in the demo.
3. **Narrative Basket Race (idea 3)**
   - It costs almost nothing extra: a duel is a basket of one per side, so it reuses the duel resolver.
   - It is where "AI proposes, math resolves" is visible: the AI picks the baskets, and the frozen spec plus member filters and weight caps make them safe.
   - **Why these three together:** they share two resolver primitives and one pricing library, and all three are European, open at about 0.5 and size L0 with the same `L0 = min(B/(φ(z0)√T), κ·c·s_1)` rule.
   - That gives one coherent pitch for the PREDICT bounty: *"the √(T−t) schedule is exactly the schedule that keeps manipulation unprofitable at every moment; we size L0 from on-chain manipulation cost and show it in the UI."*
   - If one more template fits, take Fee Pulse (S effort) rather than a D or E market.

### Red flags in the brief
- **"A is near-unmanipulable" is wrong at the margin.**
  - Aggregates are expensive to move in bulk, but a close market is flipped by one manufactured unit. That costs about $0.25–1.5k for a graduation and about $1–3 for a launch.
  - About 50% of August-2026 graduations bonded at minute 0, so bundlers can move graduations across the close almost for free.
  - Count markets therefore safely hold only about $0.5–3k of pool value. Say so openly, and display each market's "manipulation budget" in the app; that transparency is a selling point.
- **The B1 example ("WIF vs POPCAT, higher MC") opens at about 1.00.** Level duels between unequal caps are dead markets. Use growth duels.
- **The brief's lognormal threshold formula drops the Itô term and drift.**
  - The correct form is `P(MC_T > K) = Φ((ln(MC_0/K) + (μ − σ²/2)T) / (σ√T))`.
  - For a fresh token at about 30% per √h over 24h, σ²T/2 ≈ 1.1. At K = MC_0 the true driftless probability is about 0.23, not 0.5, before even counting the strongly negative empirical drift of fresh tokens.
  - Better: avoid fixed thresholds on single fresh tokens. Put lines at predictive quantiles, so fat tails barely matter, because the median is robust.
- **"Be conservative with σ" is ambiguous.** A higher σ is conservative for pricing (it pulls P0 toward 0.5). A lower σ is conservative for liquidity sizing (it raises the density at the line and so the manipulation edge). Use two estimates: σ_price = 1.2·max(σ_short, σ_long) and σ_L0 = min(σ_short, σ_long).
- **"Budget = f(manipulation cost)" needs a formula.**
  - Use `L0 = min(B/(φ(z0)·√T), κ·c·s_1)`, κ = 0.5. Add an open-interest cap `OI_max = 5·ε·c·s_total` for peer-to-peer flow.
  - The Mattdgn pm-AMM's `mint_pair` looks permissionless, so this cap needs a thin wrapper.
  - The program's time unit (seconds vs days) must be confirmed, otherwise L0 is off by a factor of 60 or √24.
  - Use the implementation's `suggest_l_zero(budget, sigmaBps)` only to cross-check LVR. It does not encode manipulation cost.
- **The "minLiquidity + minHolders + sustained" filters are capital lockup, not cost.**
  - In a constant-product pool, the attacker's own buys create the liquidity.
  - Holders can be sybils at the cost of account rent.
  - Almost all the capital is recoverable on a self-controlled token.
  - Real cost comes only from fees, absorbed organic sell flow, external arbitrage, or distribution and wallet-age filters. Agents 2 and 4 should define these.
- **American ("reaches/holds X at any time") markets fit the pm-AMM poorly.**
  - They can be decided mid-life while L_t is large. Anyone watching the same data can buy stale YES before an off-chain resolver halts trading, so up to the pool's value at that moment is lost.
  - The dynamic pm-AMM's expected LP loss of about 50% of V0 assumes Gaussian scores. Paradigm says one-off surprise events do not fit.
  - Prefer end-of-window payoffs. Always halt trading before any averaging or sustain window, and set the AMM expiry parameter to "information time" (`T_amm = T − 2W/3`).
- **The protocol is the sole LP, so every market costs a subsidy.**
  - Expected LVR is about V0/2 per market. The README of the candidate implementation (Mattdgn/pm-amm) reports E[W_T] = W0/2, and it charges 0% fees.
  - On devnet this does not matter. For the pitch, show the business model: fee ≥ 1–2%, so volume of at least 25–50× V0 is needed to break even.
- **Ladder rungs off 0.5 are capital-inefficient and may not be supported.**
  - At P0 = 0.75, only about 39% of the LP deposit is pool liquidity (reserves `x = L(φ(z) − z(1−P))`, `y = L(φ(z) + zP)`); the rest is a directional bag. At P0 = 0.05 it is about 6%.
  - Mattdgn's `initialize_market` shows no initial-price parameter. Agent 6 must confirm whether rungs at 0.25 and 0.75 need a seeding swap.
  - Median lines open at 0.5 and work either way. That is one more reason to use quantile lines.
- **The brief's 7-day same-hours baseline × 6h regime factor needs three fixes:**
  - Gamma-Poisson shrinkage, because rare events make the raw ratio pure noise.
  - Exponential weighting (half-life about 3h over 48h).
  - A changepoint reset after launchpad config or program changes. The graduation rate moved from 0.2% to 6.7% to 1.8% within months, and within August alone from 524 to 948 per day.
  - Also, count lines must be half-integers.
- **Holder counts and balances "at slot S" are not available from standard RPC.** Any condition on holders, measured at a historical slot, breaks reproducibility (principle 1) unless the resolver rebuilds balances from transfer history. Prefer metrics that need only swaps and program events for the hackathon.
- **Settlement-time edge effects.**
  - As L_t → 0, the pool's price impact explodes, and fixed-point precision limits (Q64.64 math with lookup tables in the candidate implementation) hit hardest. Halt trading at T − max(2 min, 3% of duration) even for count markets.
  - Map wall-clock times to "first slot with blockTime ≥ t" in every spec.
- **Sources checked:**
  - Paradigm, "pm-AMM: A Uniform AMM for Prediction Markets" (paradigm.xyz/2024/11/pm-amm): uniform LVR, dynamic version with constant expected loss per unit time, about half of initial wealth lost by expiry, good fit for markets that drift like a random walk, poor fit for one-off surprise events.
  - Moallemi, Robinson and Zhu (2026), "Uniform-Loss AMM for Prediction Markets", arXiv 2607.17428: liquidity can follow any target loss schedule.
  - github.com/Mattdgn/pm-amm README: invariant `(y−x)Φ((y−x)/L_eff) + L_eff·φ((y−x)/L_eff) − y = 0` with `L_eff = L0·√(T−t)`, 0% fees, admin resolve, `suggest_l_zero`, E[W_T] ≈ W0/2.
  - MadeOnSol, "Pump.fun Deployer Stats — August 2026": about 37.5k launches/day, about 660 graduations/day, 1.76% bond rate, median time to bond 1 min, 49.9% of graduations bonded at 0 min, median peak MC of graduates $31k.
