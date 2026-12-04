## Agent: Product / judges

> Lens: what wins with Phoenix (perps), World (prediction markets) and Solflare (wallet); perps tie-in; 3-minute demo; pitch; differentiation; which markets demo best live.
> Fact tags: **[Sn]** = verified at the source listed in the Appendix (section "Sources"), **(secondary)** = only seen in aggregator or commentary pages, **(inferred)** = my own reasoning, not checked.

**Headline:** Pick one wedge, which is aggregate trench markets that nobody controls, settled with a public evidence bundle. Show it with three templates that run on one data pipeline. Add a read-only "Hedge on Phoenix" panel as the perps tie-in. Make every beat of the demo resolve on camera.

### Critique of existing families

- A: **The strongest product core. Make it the flagship.** It always has a market and always resolves. No single dev controls it. Only an automated generator can produce it, which is the gap left by Polymarket, World and PumpMarket. It is also a real hedge for trenchers whose income depends on the activity regime (snipers, launch bots, KOLs, PUMP holders). Through the judges' single question, "could this be a real product that people will actually use?" [S1], this is the easiest family to defend. **What breaks:** (1) the brief calls A "near-unmanipulable", which is overstated. The OVER side can be forced by launching a token and buying your own curve to graduation. That costs roughly 20–25 SOL net per forced graduation (inferred from the classic ~85 SOL curve: buy the whole curve, then dump ~793M tokens into a ~206M-token/~79 SOL PumpSwap pool and get back ~63 SOL, plus fees). When the count lands near the line, one forced graduation flips the market. So per-side size must be capped at a few thousand USD. UNDER cannot be forced. (2) The 24–48h windows in the brief's examples cannot resolve on camera. Use 30–60 min windows for the live demo and keep 24h as the daily "headline" market. (3) Limit v1 to pump.fun. Multi-launchpad universes are roadmap.
- B1: **Best "wow" and best for sharing, but the brief's example is a dead market.** "WIF vs POPCAT: higher MC" between tokens of unequal size opens near 0 or 1 and nobody trades it. Fix it with **relative performance from a frozen baseline**: who gains more from now, measured on TWAP log-returns. That opens at about 50% by construction, and the "line" is 0% outperformance. Split duels into two tiers. **(a) Perp-listed duels** (e.g. FARTCOIN vs PUMP, both perps on Phoenix [S6]) are manipulation-resistant and hedgeable on Phoenix, so they carry the perps tie-in. **(b) Fresh-graduate duels** are the trench-fun tier, capped small. AI may choose the pairs at creation.
- B2: **The most trench-native story** (vamp culture) **and the worst on insider risk.** The vamp dev controls a thin token, and the OG dev can launch their own vamp. Pair detection is not deterministic, so it can only be proposed at creation (AI or human) and then frozen. For product purposes it is just a **spec variant of the duel**: fixed mints plus a ratio threshold, with zero new resolver code. Show one hand-approved live instance if a good vamp appears during recording. Do not build auto-detection in 6 days.
- C: **Valuable mainly as the visible "AI proposes, math resolves" moment**, which judges like when they can see guardrails. As a user product it is abstract ("what is in the basket?"). The 24h windows do not resolve in a demo, and 10+ tokens per market increase data cost. Pre-create one on Dec 5–6 so a resolved instance with evidence is on screen. Do not make it a live trading beat. MAYBE.
- D: **Cut "of the week/month" for the hackathon.** Those windows cannot settle before Dec 8, so judges never see an outcome, and "top" is ambiguous. **Reframe D as cohort survival:** "Class of 14:00: how many of this hour's graduates are still alive at 20:00?" That *is* the "Rug or Run" brand market. It is aggregate, takes 2–6h, and shows as a grid of tiles that turn green or red. The product name needs a flagship market with that name.
- E: **Cut for the hackathon.** The dev controls the outcome by construction, and fresh wallets break any attribution. It also carries reputational risk with Solflare, a wallet with millions of users that would be surfacing "bet on this dev". The only angle with product value is the **dev commitment bond** idea in the brief: a dev posts a YES stake as a public trust signal. The PREDICT pm-AMM already supports "crowd-funded commitment vaults" [S3], so this is a credible single roadmap slide, not a build item.

### Market ideas (ranked)

#### 1. Graduation Pulse (hourly over/under)
- Question shown to users: "Will more than 27.5 pump.fun tokens graduate between 14:00 and 15:00 UTC?"
- Family: A
- Universe: Every mint created by the pump.fun bonding-curve program whose curve completes and migrates to PumpSwap, with the migration transaction inside the window. pump.fun only in v1. Optional frozen "organic" filter, to be tuned by Agent 2: exclude graduations where one funding cluster supplied more than 50% of curve buys.
- Metric + resolution rule: S_start / S_end = first slot with `blockTime ≥` window start / end. N = number of distinct mints with a confirmed migration (curve complete → PumpSwap pool create) instruction in a slot in [S_start, S_end). OVER (YES) iff N > line. The evidence bundle lists N tx signatures, their slots and the resolver commit hash. Anyone can replay it from mainnet tx history.
- Window / duration: 60 min. Demo variant: 30 min. Headline variant: 24h, 00:00–24:00 UTC. The market is created at window start and trades in-play, which is the fun part. The pm-AMM minimum duration is 300 s [S4], so all three variants are valid.
- Line / opening price: λ = 7-day same-hour baseline × regime factor (last 6h actual ÷ expected), with negative binomial dispersion fitted to recent hourly counts. Line = median + 0.5, so the market opens at about 50%. 27.5 is illustrative: ~660 graduations/day ÷ 24 in Aug 2026 (brief). The UI shows the rationale in one sentence ("expected 27.1 = baseline 24.6 × regime 1.10"). L0 comes from the manipulation cap below.
- Manipulation vectors + estimated cost to manipulate: Only OVER can be forced. Launch, buy your own curve to completion, dump after migration: ≈20–25 SOL net per forced graduation (inferred, assumes classic curve parameters; Agents 2 and 4 to verify the current curve). Near the line, a single forced graduation flips the outcome, so **cap per-side open interest at about 1× that cost (a few thousand USD)**. Raise the cap only if the organic filter holds. UNDER cannot be forced. An indexer outage cannot change the outcome, because resolution replays from the chain.
- Insider risk: Low. Only pump.fun itself can shift the rate (fee or incentive changes; the brief notes a 6.7% spike after one). That is irrelevant for 60-min windows. For 24h windows, avoid days with announced changes.
- Data needed + likely source: PumpPortal WebSocket for the live counter (UI only). Resolution replays pump.fun and PumpSwap program transactions via Helius (getSignaturesForAddress + getTransaction or enhanced transactions). The 7+ day baseline comes from a Dune backfill or our own Postgres. Helius and OrbitFlare give participants free RPC [S1].
- Demo appeal (1–5): 5. A live scoreboard ("19 / 27.5, 14 min left"), the price moves on every graduation, and it resolves on camera.
- Build effort (S / M / L): S–M (counter + resolver S; the baseline backfill for the model pushes it to M)
- Verdict: BUILD

#### 2. Rug or Run: Class of HH:00 (cohort survival)
- Question shown to users: "Class of 14:00: will at least 6 of the 24 tokens that graduated 13:00–14:00 UTC still be at or above their graduation price at 20:00?"
- Family: NEW (A × D; replaces "runner of the week")
- Universe: The frozen list of mints that graduated in the cohort hour (same definition as #1), published in the spec when the market is created at cohort close. Anti-sybil rule, frozen at creation: mints from the same deployer cluster count once (Agent 2 to define the clustering).
- Metric + resolution rule: Per mint, P_grad = pool price at PumpSwap pool creation (from reserves in the create-pool tx, SOL-denominated so SOL/USD moves cancel). P_end = time-weighted average of swap prices in the canonical pool over [T_end − 30 min, T_end). If there are no swaps in that window, use the last swap price before it. Survivor ("RUN") iff P_end ≥ P_grad AND pool SOL reserve at the last swap before T_end ≥ X SOL. S = number of survivors. YES iff S ≥ line. A 40-second wick above P_grad does not count, because the 30-min TWAP decides.
- Window / duration: Cohort hour (already closed at creation) + 6h horizon. Demo variant: 2h horizon.
- Line / opening price: Beta-binomial on the survival rates of the last 7 days of hourly cohorts at the same horizon, regime-adjusted. Line = median survivor count for this cohort size, so the market opens at about 50%.
- Manipulation vectors + estimated cost to manipulate: OVER: prop up the marginal tokens that sit just below P_grad and hold the 30-min TWAP. That costs a few SOL to tens of SOL per token, depending on how far below it is (inferred). UNDER: dump tokens you hold. Devs and snipers hold supply in their own cohort token. Cap per-side OI at about the cost of tipping 1–2 marginal tokens (≈ $1–3k for a cohort of 20–30).
- Insider risk: Medium-low. Each dev can rug their own token (pushing UNDER) but controls only ~1/N of the outcome. Multi-token devs are collapsed by the cluster rule.
- Data needed + likely source: The graduation list from #1. PumpSwap swap events for TWAP and reserves, via Helius tx replay. Birdeye or Solana Tracker only for UI charts, never for resolution.
- Demo appeal (1–5): 5. This is the brand market: 24 tiles flip green (RUN) or red (RUG), each tile opens its own evidence, and the wick tooltip ("wick ignored: TWAP 0.82× grad") shows principle 4 visually.
- Build effort (S / M / L): M
- Verdict: BUILD

#### 3. Hedgeable Duel (perp-listed trench graduates) + "Hedge on Phoenix" panel
- Question shown to users: "FARTCOIN vs PUMP: will FARTCOIN outperform PUMP between now and 20:00 UTC Sunday?"
- Family: B1
- Universe: A fixed pair [A, B] of Solana-native SPL tokens that (a) have a Phoenix perp market (verified today: PUMP and FARTCOIN, listed on Solflare Perps, which Phoenix powers [S6]; BONK reported (secondary) [S16]) and (b) have canonical on-chain pools with ≥ $1M liquidity. Pool addresses are frozen in the spec.
- Metric + resolution rule: r_X = ln(TWAP_X[end − 1h, end) / TWAP_X[start − 1h, start)), from swap prices in the frozen pools, with the same quote asset for both. YES iff r_A − r_B > 0. A tie (|diff| < 1e-6) resolves NO (frozen rule). Resolution uses on-chain spot only. Perps are used only for hedging, never as the resolution source.
- Window / duration: 4h (demo); 24–72h (headline, e.g. a weekend duel).
- Line / opening price: Line = 0% outperformance. Opening P = Φ(μ / (σ_R·√T)) with μ ≈ 0, so about 0.50. σ_R is the 7-day realized hourly vol of ln(A/B) with a fat-tail haircut. The same σ_R drives L0 and the hedge display.
- Manipulation vectors + estimated cost to manipulate: Someone would have to move a large-cap token's 1h TWAP against CEX and perp arbitrage. The cheap case is nudging a near-tie: moving the 1h TWAP ~0.2% plausibly ties up tens of thousands of USD at risk (inferred). This is the template that supports the **largest markets** (≈ $10–25k per side, to be confirmed by Agent 3).
- Insider risk: Low. PUMP is a company token, so pump.fun news (e.g. buybacks) is information risk, not manipulation. Disclose it on the market page.
- Data needed + likely source: Helius tx replay of the frozen pools for TWAP; Birdeye for UI charts. Phoenix public market-data endpoints `GET /v1/market/{symbol}/mark-price` and `GET /v1/funding/{symbol}/rates` [S7] for the hedge panel.
- Demo appeal (1–5): 4. A tug-of-war bar, plus a panel that reads "Your 200 YES ≈ long $310 FARTCOIN / short $310 PUMP → hedge: short FARTCOIN-PERP, long PUMP-PERP on Phoenix", with a button that opens Phoenix / Solflare Perps. Hedge notional = N·φ(d) / (σ_R·√τ) per leg. The panel is display-only and approximate, and greys out in the last 10% of the window because gamma explodes near expiry.
- Build effort (S / M / L): S–M (duel resolver S + hedge panel S; pool TWAP is M but shared with #2)
- Verdict: BUILD

#### 4. Trench Duel: fresh graduates and vamp vs OG
- Question shown to users: "Will $VAMP reach 25% of $OG's market cap (30-min TWAP) before 22:00 UTC?"
- Family: B1 / B2
- Universe: Two mints proposed at creation by the generator. AI ranks vamp candidates by ticker, name and image similarity, and fresh-duel candidates by filtered graduate activity. Hard filters, frozen at creation: both graduated, canonical PumpSwap pool ≥ X SOL, top-10 non-pool holders ≤ 40%, deployer holding ≤ 10%. A human approves each pair in v1.
- Metric + resolution rule: Q(t) = MC_vamp / MC_og, where each MC = rolling 30-min TWAP of swap price × fixed total supply, evaluated at 1-min steps. YES iff Q(t) ≥ 0.25 at any step before the deadline. The fresh-duel variant uses #3's metric.
- Window / duration: 2–12h
- Line / opening price: Lognormal on the ratio, with a conservative (high) σ from both tokens' short history. Thresholds are chosen so the opening P is in [0.2, 0.5]. The model will be wrong more often here, so liquidity is kept small.
- Manipulation vectors + estimated cost to manipulate: Cheap. A 50–200 SOL vamp pool can be pushed 2–5× with tens of SOL. Sustaining a 30-min TWAP costs more, but most holders are the dev's. Cap at ≈ $200–1,000 per side.
- Insider risk: High. The vamp dev controls supply and timing, and the OG dev can launch their own vamp. The UI labels it "insider-exposed, capped".
- Data needed + likely source: The pool replay from #2/#3. Token metadata (name, ticker, image) for similarity from PumpPortal and Helius DAS, used at creation only.
- Demo appeal (1–5): 5
- Build effort (S / M / L): S as a pure spec variant with manual pair approval; M with auto-detection
- Verdict: MAYBE (stretch: one hand-approved instance, no auto-detection)

#### 5. Next Millionaire (daily headline)
- Question shown to users: "Will any pump.fun token launched today hold a $1M market cap for 30 straight minutes before 23:59 UTC?"
- Family: A / D
- Universe: Mints created by the pump.fun program with creation slot in [00:00 UTC, deadline). In practice only graduated tokens can qualify.
- Metric + resolution rule: A token qualifies if every 1-min sample (last swap price in the canonical pool at each minute boundary × total supply) over some 30-min run is ≥ threshold, and pool liquidity ≥ $50k throughout. YES iff ≥ 1 token qualifies. Denominate the threshold in SOL fixed at creation (e.g. $1M ÷ SOL/USD at creation) to avoid needing an oracle at resolution.
- Window / duration: 24h. The UI can show "locked YES" early, but the pm-AMM resolves only after `endTs` [S4].
- Line / opening price: P = 1 − e^(−λ), with λ from 14-day daily counts of qualifiers × regime factor. The threshold is chosen from {$0.5M, $1M, $2M} to get the opening price closest to 50%.
- Manipulation vectors + estimated cost to manipulate: Forcing a sustained $1M cap with ≥ $50k liquidity means buying a large share of supply and holding it for 30 min: ≥ $100k of capital at risk, with losses of tens of thousands (inferred). Cap ≈ $10k per side.
- Insider risk: Low-medium. A team with a war chest could do it, but the cost is far above the cap.
- Data needed + likely source: Same pipeline as #2 (graduates + pool swaps via Helius). The threshold uses SOL/USD at creation only (Pyth or Birdeye; the frozen value goes in the spec).
- Demo appeal (1–5): 4 (a "millionaire watch" board with suspense)
- Build effort (S / M / L): S (reuses #2)
- Verdict: MAYBE

#### 6. Trench 50 Index Up/Down
- Question shown to users: "Will the Trench 50 index be higher at 15:00 than at 14:00 UTC?"
- Family: NEW
- Universe: The top 50 pump.fun graduates of the last 14 days by 24h-TWAP MC, each with liquidity ≥ $100k. The list is computed and frozen at creation and published in the spec.
- Metric + resolution rule: Index return = equal-weight mean of ln(15-min TWAP at end / 15-min TWAP at start) per constituent. YES iff > 0.
- Window / duration: 60 min (World-style short duration [S9]); 24h variant
- Line / opening price: Line 0; P ≈ 0.5 (an optional momentum tilt from the regime factor)
- Manipulation vectors + estimated cost to manipulate: Equal weighting makes the thinnest constituent the weak link. Moving one $100k-liquidity token 20% for 15 min moves the index ~0.4%. A near-zero flip costs roughly $5–20k (inferred). Cap ≈ $3–5k.
- Insider risk: Low
- Data needed + likely source: Helius replays of 50 pools (heavy), or Birdeye OHLCV, which is not reproducible from the chain and therefore breaks principle 1.
- Demo appeal (1–5): 3 (familiar to World's judges, less trench-specific)
- Build effort (S / M / L): M–L
- Verdict: ROADMAP. It is the natural underlying for the pitch's closing line: "next, a Trench Index perp on Phoenix."

#### 7. AI Narrative Basket Duel
- Question shown to users: "AI agents vs dogs: will the AI basket outgrow the dog basket between 00:00 and 24:00 UTC tomorrow?"
- Family: C
- Universe: 2 baskets × 5 mints proposed by the generator (an LLM classifies trending graduates by name, description and image). Filters: liquidity ≥ $100k, age ≥ 24h, deployer ≤ 10%. Frozen in the spec together with the AI's one-line rationale for each member.
- Metric + resolution rule: Basket return = equal-weight mean of ln(1h TWAP at end / 1h TWAP at start). YES iff R_A > R_B.
- Window / duration: 24h
- Line / opening price: Line 0; P from lognormal on the basket spread ≈ 0.5
- Manipulation vectors + estimated cost to manipulate: The thinnest member is the weak link. Moving one $100k-liquidity token 20% for 1h moves its basket 4% and costs ≈ $20–40k at risk (inferred). Cap ≈ $2–5k.
- Insider risk: Low-medium
- Data needed + likely source: An LLM at creation only. Pool replays via Helius at resolution.
- Demo appeal (1–5): 3
- Build effort (S / M / L): S once duel/TWAP infra exists (a basket is a duel over averages)
- Verdict: MAYBE. Pre-create on Dec 5–6 and show it resolved, next to a "proposed by AI, checked by guardrails, resolved by math" panel.

#### 8. Dev Commitment Bond
- Question shown to users: "Dev bond: will $X still be ≥ $250k MC (1h TWAP) on Dec 15? The dev has staked 500 USDC on YES."
- Family: E
- Universe: One mint whose dev opts in and proves control of the deployer wallet by signing a message.
- Metric + resolution rule: 1h TWAP MC at the deadline ≥ threshold → YES
- Window / duration: 7 days
- Line / opening price: The dev picks the threshold. The opening price comes from a lognormal survival model. The dev's YES stake sits in a pm-AMM commitment vault [S3].
- Manipulation vectors + estimated cost to manipulate: Supporting the price is intended; that is the point of a bond. The attack is the dev buying NO from sybil wallets and then rugging. Mitigation: cap the NO side at no more than the bond.
- Insider risk: High by design
- Data needed + likely source: Pool replay (Helius); the dev's signature
- Demo appeal (1–5): 3
- Build effort (S / M / L): M–L
- Verdict: ROADMAP

### My top 3 for the hackathon

1. **Graduation Pulse (#1).** It is the market that best proves the thesis, "auto-generated, model-priced, math-resolved", in 60 seconds of video. A live counter moves the price, and the market resolves on camera with a list of tx signatures anyone can check. It maps to World's playbook of short-duration, always-on markets [S9], applied to something World does not list. It is the cheapest to build (the graduation events feed everything else), and it has a real user story: a hedge on trench activity. Ship it with honest caps; do not claim it is "unmanipulable".
2. **Rug or Run: Class of HH:00 (#2).** The product is named after it, and it is the most memorable visual (a grid that turns green or red). It shows principle 4 (sustained, not wicks) in one tooltip, and it is aggregate, so its insider story is "bet on the trenches, not on a dev", which is the opposite of PumpMarket's per-token bets. It reuses #1's graduation feed, plus pool swap replay that #3 also needs.
3. **Hedgeable Duel + "Hedge on Phoenix" panel (#3).** This is the **perps tie-in**, and the only one that is credible in 6 days. Phoenix already lists trench graduates such as PUMP and FARTCOIN [S6]. A FARTCOIN vs PUMP duel can be hedged with a Phoenix pair trade, and the panel computes it from Phoenix's public mark-price and funding endpoints [S7]. It is also the deepest and most manipulation-resistant market type, and it gives Solflare a story ("from the Trenches tab to Solflare Perps in one tap" [S5]). Execution stays on Phoenix via a deep link: there is no Phoenix perps devnet in the docs, and access may be invite-gated [S7].

**Why these three together:** one indexer (pump.fun migrations + pool swaps), one generic resolver, three spec templates. Each template maps to one judge: Pulse → World, Class-of → the trenchers / Solflare's consumer surface, Duel + hedge → Phoenix. If Day 5 has slack, add #4 (vamp) as a spec-only variant and pre-create one #7 basket for the "AI proposes" beat. Everything else goes on one roadmap slide.

### Red flags in the brief

- **Too many wedges.** The brief leans toward demoing A + B + C + D. The official page says "Pick one wedge and make it excellent" and judges against one question: "could this be a real product that people will actually use?", looking for a real user and problem, a working end-to-end demo, a reason it belongs on Solana, and quality of execution [S1]. The wedge should be "trench-native aggregate markets with reproducible resolution". Families are *templates inside* that wedge, not separate products. The prize split is flat ($9.9k → $7.1k across 6 places [S1]), so a polished, complete product beats a sprawling one.
- **Submission requirements in the brief are from a different event.** "≤3 min video, GitHub repo, devnet OK" matches the *March 2026* Prediction Markets Hack [S2]. The December page only requires "at least one link: GitHub, live demo, or video" and says nothing about video length or devnet [S1]. Deliver all three anyway: a live devnet URL, a public repo, and a ≤3-min video. Disclose the open-source parts we reuse (e.g. `@pm-amm/sdk`), as the rules allow [S1].
- **Judging runs until Dec 15 [S1], so the app has to stay alive that long.** If the indexer or generator dies on Dec 9, judges see an empty board. Budget a small always-on VM, use the free Helius/OrbitFlare RPC [S1], and add an alert. The board should always have ≥ 3 open markets.
- **Judges must be able to trade in one tap.** The pm-AMM kit says the jury wants a deployed devnet URL and that burner wallets let them trade in one tap [S4]. Offer "Connect Solflare" first (a judge) and "Try as guest" (burner wallet) second. Auto-fund both from our own pre-funded mUSDC wallet, because the faucet allows 1,000 mUSDC per wallet per hour [S4].
- **The PREDICT bounty is not what the brief implies.** It is a "$1,000 investment (not a grant)", and the page says traction (real on-chain users, trades, volume, fees) is the biggest factor [S1]. The pm-AMM runs on **mainnet with real USDC under the same program ID** [S3]. Devnet trades may count for little there, although the kit itself says judging is "at the jury's discretion" and asks for a devnet URL [S4]. Decision for Luka: either accept a weaker bounty case and maximize *devnet* users (share the link in trench chats on Dec 5–8), or run a tiny, geofenced mainnet pilot. That brings real-money gambling/regulatory exposure on memecoins, which is a legal call, not a product call. The main track is worth 7–10× the bounty and does not need mainnet.
- **The pm-AMM facts in the brief are partly wrong.** (a) Principle 7 says "pm-AMM is binary". The PREDICT pm-AMM supports binary *and* 2–32-outcome markets plus commitment vaults [S3]. Binary is still the right choice (its multi-outcome probabilities only sum to 1 at seeding and resolution [S3]), but the reason in the brief is wrong. (b) The candidate repo in the brief is `Mattdgn/pm-amm`. The official site points to `github.com/sparkfun-labs/pm-amm`, `@pm-amm/sdk`, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` [S3]. (c) There is a **2% fee on the USDC leg, split 50/50 between protocol and market creator** [S3]. That makes a short-window round trip cost ~4%, which matters for pricing, and it gives a built-in business model: the generator is the creator and earns ~1% of volume. (d) Minimum market duration is 300 s [S4]. (e) There is no audit, and the upgrade authority is a single key [S3]. Say so in the README.
- **"Deterministic resolution" is off-chain determinism plus a trusted key.** In the pm-AMM, the market creator resolves manually with `resolveMarket(market, "yes" | "no")`; there is no oracle [S4]. Pitch it as **"reproducible: the key only signs what a public script outputs, and anyone can re-run it"**, not as "trustless". World's judges know this pattern well: a commentator criticized World for a single operator key doing creation and resolution (secondary, vendor commentary) [S11]. Do **not** attack World in the pitch. Present the evidence bundle as something any venue could adopt, World included. Roadmap: multiple independent re-runners co-sign.
- **"Anyone can re-run" fails for some metrics in principle 4.** Unique holders and liquidity at a *past* slot cannot be read from standard RPC (it serves current account state). Either derive them from tx history (holders means replaying every transfer, which is heavy), or put signed snapshots in the evidence bundle. For the 6-day build, prefer metrics that come from tx logs: migration events, swap prices and post-swap reserves. Use holder counts only as a creation-time filter, not as a resolution input (Agent 4 to confirm).
- **A is not "near-unmanipulable".** OVER can be forced at roughly 20–25 SOL per graduation (inferred), and near-the-line flips are cheap. The demo should show the cap ("max $4k per side, because forcing one graduation costs ~23 SOL"), not hide it. That cap *is* the manipulation-resistance story.
- **Long windows break the demo.** Anything ≥ 24h, and any week/month window, must be pre-created on Dec 5–6 so it is resolved on recording day. Live beats must use 30–120 min windows.
- **The perps tie-in has hard limits.** No devnet or testnet for Phoenix perps appears in the docs, and there is a wallet whitelist/invite check endpoint [S7]. Phoenix and Solflare Perps are geo-restricted (US/UK, plus CA per Phoenix terms) (secondary). So the hedge is **read-only data + a deep link**. Do not promise in-app perp execution. Phoenix onboarding supports referral codes [S7], so a hedge-referral revenue line is plausible (inferred).
- **The competitive landscape in the brief is incomplete.** Solflare already has a Predict tab (Kalshi via DFlow, since Dec 2025) and Phoenix perps (Aug 2026) [S8][S5]. Phantom carries World [S9]. Jupiter offers Polymarket markets (secondary) [S13]. pump.fun's Predict tab is Polymarket (sports, eSports, world events, crypto) and **pump.fun's perps route to Hyperliquid** [S13]. Pumpcade (pump.fun-backed, $1M pre-seed, Apr 2026) runs 60-second-to-30-minute markets resolved from "deterministic data" [S14]. worm.wtf offers permissionless markets with AI-drafted rules and UMA resolution (secondary) [S15]. So the positioning is "the **Trenches tab**", not "prediction markets on Solana".
- **The brand "Rug or Run" is a risk with a wallet judge.** Solflare (millions of users) and the Solana Foundation may read it as "gambling on scams". Keep the name (it is memorable and trench-native) but frame the product as "trench analytics you can trade". Keep v1 on play money. Name geofencing in the roadmap: Polymarket is close-only in the US, UK, FR, DE and AU [S13].
- **Liquidity: "who LPs?" will be asked.** On devnet it is our mUSDC. The product answer: protocol-seeded L0, capped by manipulation cost, funded by the creator half of the 2% fee [S3]. Ladders split already-small caps three ways, so show them as sportsbook-style "alt lines" behind the main line, and ship only the median line in the demo.
- **Telegram bot vs Blinks.** If one distribution feature fits, a Solana Action/Blink per market is more Solflare-native than Telegram (Solflare reportedly renders Blinks (secondary) [S17]). Treat it as a stretch goal, since devnet Blink support is unverified.

### Appendix: demo story, pitch and judge fit

**What each judge likely rewards (inferred from what they ship)**

| Judge | What they ship (verified) | What wins them (inferred) | Our hook |
|---|---|---|---|
| **Phoenix** (Ellipsis Labs) | On-chain perps; ~65+ markets in Solflare, up to 25x, USDC collateral [S5]; lists trench graduates such as PUMP and FARTCOIN [S6]; public REST/WS + Rise SDK [S7] | New flow onto Phoenix perps; robust risk design on long-tail assets | A "Hedge on Phoenix" panel on every hedgeable market; "market size capped by manipulation cost" is the same problem as setting OI caps on memecoin perps; roadmap: a Trench Index perp |
| **World** | Solana-native PM, live in Phantom since Jul 1 2026; world.xyz standalone with a 1M waitlist; 150k+ markets; Chainlink Data Streams + CRE resolution; CASH settlement; short-duration BTC up/down [S9][S10] | Market creation at scale, trustworthy automated resolution, engagement from short-duration markets | A long-tail **market factory** with a reproducible evidence bundle per market: a category World does not list today |
| **Solflare** | Predict tab (Kalshi/DFlow) since Dec 2025 [S8]; Phoenix perps since Aug 2026 [S5]; mobile-first | In-wallet consumer surfaces that drive daily use; clean wallet UX | "You have Predict and Perps; we are the missing **Trenches** tab." Solflare connect first, mobile-responsive, one-tap from a market to Solflare Perps |

**Perps tie-in options, ranked**
1. **"Hedge on Phoenix" panel** (S, BUILD). For markets whose underlyings have Phoenix perps, show the delta-equivalent perp notional and funding, plus a deep link. Read-only: mark price and funding endpoints [S7].
2. **Perp-listed duels as a template** (S, BUILD). The duel itself is a pair-trade expression, so the hedge is natural.
3. **A loose PUMP proxy for Pulse** (display only, MAYBE). pump.fun activity and the PUMP token are related, but the correlation is unproven, so call it "related", not "hedge".
4. **LP vault delta-hedging on Phoenix** (L, ROADMAP).
5. **A Trench Index perp listed on Phoenix**, with our index as the underlying (ROADMAP, closing line).

**Pitch**
- One line: **"Rug or Run is the trenches tab for your wallet: prediction markets that create, price and settle themselves from on-chain data, never bigger than the cost to rig them, and hedgeable on Phoenix."**
- Tagline: **"Bet on the trenches, not on a dev."**
- Why Solana: the underlying (pump.fun and PumpSwap) *is* Solana, and every event is replayable by slot and tx signature. Cheap, fast transactions make 30–60 min in-play markets viable. Distribution already exists (Solflare, Phantom), and so does the hedge venue (Phoenix).

**Differentiation**

| | PumpMarket [S12] | Polymarket in pump.fun [S13] | Rug or Run |
|---|---|---|---|
| Markets | Single token: "graduates within ~1h?" | Sports, eSports, world events, crypto | Trench aggregates (pulse, cohorts), duels, baskets |
| Mechanism | Parimutuel pool: no live price, no exit | Polymarket order books | pm-AMM: live price, exit any time, liquidity decays toward expiry |
| Creation | Anyone creates a market per token | Curated by Polymarket | Auto-generated from templates; AI may propose; spec frozen and hashed |
| Opening price | None (pool) | Market-made | Model line + opening price, with a one-line rationale in the UI |
| Resolution | On-chain checks via Bitquery/Helius/Birdeye | Polymarket rules (UMA optimistic oracle) | Public script + evidence bundle (slots, tx signatures, commit hash); `verify` CLI |
| Insider exposure | High (a dev can bond their own token) | n/a | Aggregate by default; sized below manipulation cost; insider-exposed templates labeled and capped |
| Perps | none | pump.fun perps route to Hyperliquid | Phoenix hedge panel (Solana-native) |

PumpMarket's own launch numbers were modest: 63 markets and 66 SOL of volume in its first 48h on mainnet [S12]. That supports the view that single-token graduation bets are a thin product, and aggregate markets with live prices are the bigger opportunity (inferred).

**3-minute demo script, beat by beat**
- **0:00–0:12 Hook.** Solflare's Predict and Perps tabs and pump.fun's Predict tab, all showing sports and majors. "Every Solana front end now has a Predict tab. None of them lets you trade the thing Solana users actually trade all day: the trenches."
- **0:12–0:35 The board.** Three live markets, all opened automatically in the last hour: Pulse ("19 / 27.5, 14 min left"), Class of 14:00 (24 tiles), FARTCOIN vs PUMP. Each card reads "auto-generated 14:00:03 · spec hash 9f3a… · rules frozen". "Nobody typed these."
- **0:35–0:55 Why this line.** Open Pulse: "expected 27.1 = baseline 24.6 × regime 1.10 → opens at 50%". "Max $4k per side: forcing one extra graduation costs ~23 SOL. Markets are never bigger than the cost to rig them."
- **0:55–1:25 Trade.** Connect Solflare (devnet) → buy OVER for 100 mUSDC → price 0.50 → 0.56. A real graduation lands and the counter ticks to 20; the price moves. A small sparkline shows liquidity shrinking toward expiry (pm-AMM).
- **1:25–1:50 Phoenix hedge.** Open FARTCOIN vs PUMP → buy YES → the panel shows "≈ long $310 FARTCOIN / short $310 PUMP → hedge on Phoenix" → the button opens Phoenix / Solflare Perps.
- **1:50–2:30 Resolution (clearly labelled cut to expiry).** Pulse resolves "31 > 27.5 → OVER". The evidence page shows the slot range, 31 clickable tx signatures and the resolver commit. A split-screen terminal runs `verify <market>`, re-fetches from mainnet, and prints "31 ✓". Then the Class of 14:00 grid settles: 7 green / 17 red → "7 ≥ 6, RUN". One red tile shows "wick ignored: TWAP 0.82× grad".
- **2:30–2:45 Claim + guardrails.** Claim in Solflare. Guardrails panel: "Generator proposed 41 markets today: 12 published, 29 rejected (thin liquidity, deployer > 10%, cap below minimum)." This is the "AI proposes, math resolves" proof.
- **2:45–3:00 Close.** "Trenches tab for Solflare · long-tail market factory for World · hedges and a Trench Index perp on Phoenix. Rug or Run: bet on the trenches, not on a dev."

**Which markets demo best live**
1. **Graduation Pulse (30–60 min):** a ticking scoreboard; it always resolves, and every graduation is a visible event.
2. **Class of HH:00 (2h demo horizon):** a tile grid that settles; the brand moment; shows the wick rule.
3. **Perp-listed duel:** a tug-of-war bar plus the Phoenix hedge. It moves slowly, so show it traded, not resolved.
Weakest live: narrative baskets (abstract, 24h), runner-of-week (cannot resolve), dev markets (insider-exposed, slow), auto-detected vamps (you cannot schedule a vamp).

**Recording logistics (inferred)**
- Record on **Dec 7** during active trench hours. Pre-create a 2h Class-of market and 24h markets on Dec 5–6 so several resolve during the session.
- Keep a clearly labelled **"replay mode"** (the resolver run on a past window's real slots) as a backup if the trenches are quiet. It also demonstrates determinism.
- Freeze features at noon on Dec 7 and submit on the morning of Dec 8. The deadline is Dec 8, 4:00 PM ET = 21:00 UTC = 22:00 Belgrade [S1].

**Sources**
- [S1] Official hackathon page: https://hackathons.solana.com/hackathons/perps-and-prediction-markets (deadline, $51k pool and split, judges World/Phoenix/Solflare, single judging question, "Pick one wedge", submission = at least one link, PREDICT bounty terms incl. traction weighting and "$1,000 investment (not a grant)", OrbitFlare/Helius RPC). Corroborated by https://solanacompass.com/news/solana-perps-and-prediction-markets-hackathon-offers-51k-as-superteam-and-coingecko-open-the-long-tail-hackathon
- [S2] March 2026 Prediction Markets Hack (≤3-min video requirement): https://solana.com/prediction-markets-hack
- [S3] PREDICT pm-AMM: https://predict-pm-amm.dev (mainnet + devnet, same program ID, binary + 2–32 outcomes + commitment vaults, 2% fee split, centralized resolution authority, no audit, single upgrade key, repo sparkfun-labs/pm-amm)
- [S4] pm-AMM hackathon kit: https://predict-pm-amm.dev/hackathon.md (300 s minimum duration, creator resolves via `resolveMarket`, mUSDC faucet 1,000/hr/wallet, burner wallets for the jury, devnet URL)
- [S5] Solflare × Phoenix perps (Aug 2026, 65+ markets, 25x, USDC): https://solanacompass.com/news/solflare-adds-native-phoenixtrade-perps-giving-users-65-leveraged-markets-inside-the-wallet
- [S6] Solflare Perps market list powered by Phoenix (PUMP, FARTCOIN, KPEPE, DOGE visible): https://www.solflare.com/perps/trade/?page=2
- [S7] Phoenix docs index (Rise SDK, REST/WS, mark-price and funding endpoints, wallet invite check, referral onboarding; no devnet mentioned): https://docs.phoenix.trade/llms.txt
- [S8] Solflare Predict via Kalshi/DFlow: https://defirate.com/news/prediction-markets-launch-in-solflare-wallet-via-kalshi/ (June 2026 redesign, mobile-only: secondary, from search summaries)
- [S9] World launch in Phantom (Jul 1 2026, BTC up/down + World Cup): https://theblock.co/news/business/2026-07-01-solana-based-prediction-market-app-on-phantom-wallet-launches-406900
- [S10] World standalone, 1M waitlist, 150k+ markets, Chainlink resolution, CASH: https://thedefiant.io/news/markets/world-xyz-opens-solana-prediction-market-to-1m-person-waitlist-with-chainlink-powering-resolution
- [S11] Operator-key critique of World (secondary, vendor commentary, unverified against program code): https://chainstack.com/world-xyz-vs-polymarket/
- [S12] PumpMarket (parimutuel, ~1h graduation markets, anyone can create, 63 markets / 66 SOL in first 48h; sponsored press release): https://cointelegraph.com/press-releases/pumpmarket-brings-prediction-markets-to-pump-fun-build-in-public-hackathon
- [S13] pump.fun Predict tab = Polymarket (Nov 16 2026), perps via Hyperliquid since October, Polymarket close-only jurisdictions: https://solanacompass.com/news/pumpfun-adds-polymarket-prediction-markets-to-its-mobile-app ; Jupiter Predict mention (secondary): https://crypto.news/pump-fun-polymarket-prediction-markets-mobile-app/
- [S14] Pumpcade (pump.fun-led $1M pre-seed, Apr 2 2026): https://www.theblock.co/post/396213/pump-fun-pre-seed-funding-round-livestream-prediction-markets-pumpcade
- [S15] worm.wtf (secondary listing): https://madeonsol.com/compare/solflare-vs-worm-wtf
- [S16] BONK perp on Phoenix (low-quality source, unverified): https://www.hokanews.com/2026/09/phoenixtrade-lists-bonk-with-up-to-10x.html
- [S17] Solflare renders Blinks (secondary): https://en.coinotag.com/glossary/solana-blinks
