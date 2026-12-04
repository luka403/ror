## Agent: pm-AMM scout (Agent 6)

> **Scope.** I checked which pm-AMM the PREDICT bounty means, what it actually supports, what we would have to build, and how well each market family fits the AMM's math.
> **Method.** Facts marked **[V]** were verified by me on 2026-12-02 against a URL, a repo file and line, or a read-only devnet/mainnet RPC call. Facts marked **[I]** are my inference. Full evidence is in the appendix.
>
> **Headline.** The bounty's pm-AMM is **not** `Mattdgn/pm-amm`. It is the $PREDICT fork **`sparkfun-labs/pm-amm`**: program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, the same ID on devnet and mainnet, with TypeScript SDK `@pm-amm/sdk@0.2.0`.
> It already covers market creation at a model-set opening price, L0 from the seed deposit, √(T−t) liquidity decay, resolution by the market authority, claim/redeem, and any classic-SPL collateral. **v1 needs zero Rust.**
> The binding constraints are:
> - no early resolution, no trading halt and no VOID outcome;
> - the "L0 from sigma" helper ignores sigma;
> - a swap costs about 0.5–0.6M compute units (CU);
> - path-dependent markets ("crossed X", "reach X within 48h") fit the AMM badly.

### Critique of existing families
- A: **Best pm-AMM fit of the five.**
  - *Why it fits.* A count over a window is a sum of many small, roughly independent events, so the remaining uncertainty shrinks like √(T−t). That is exactly the "Gaussian score" process the dynamic pm-AMM is designed for (L_eff = L0·√(T−t)), so LP losses should stay near the paper's expected value and price jumps are rare. The count only goes up, so passing the line early is a predictable drift toward 1, not a surprise jump.
  - *Problem 1.* 24–48h windows can't resolve inside a 3-minute demo. Add 15-min and 1-h variants; the on-chain minimum duration is 300 s [V].
  - *Problem 2.* "New tokens holding ≥$1M for 1h+" is a rare-event count (λ ≈ 5–20). It moves in lumps, and anyone watching on-chain data knows each increment up to an hour before it becomes official. It needs a much smaller seed than the graduation count.
  - *Problem 3.* A launchpad rule change mid-window is a jump the AMM can't absorb. Freeze program IDs and instruction discriminators in the spec.
  - *Problem 4.* Plain pm-AMM markets have no VOID outcome [V], so every spec must name a deterministic fallback outcome for data outages.
  - *Upgrade.* The program supports multi-outcome groups. Quartile buckets (idea 4) express a distribution better than three ladder rungs.
- B1: **Good fit only if the market is terminal** (decided by values at T).
  - *Use relative growth.* "Who outgrows whom between creation and T", on log-returns of 30-min TWAPs, is a log-ratio random walk settled at T: the pm-AMM's design case.
  - *Avoid "higher MC at T".* Between tokens of unequal size it opens near 0 or 1; a 3× cap gap almost never closes in a day. Near the extremes the pool holds little value, and the opening price is clamped to 1–99% anyway [V]. Use relative growth, with a handicap so the market opens at 40–60%.
  - *Whale risk is bounded [I].* A fully informed or manipulating trader can take at most the pool's current value from the AMM, V_t ≤ seed·√((T−t)/T). Size the seed against the cost of moving the cheaper token's closing TWAP.
- B2: **Poor fit as written.**
  - *Early decision.* "Reach 50% of the original within 48h" is a first-passage ("touch") event. Once hit, YES is certain, but the program can neither resolve before `end_ts` nor halt trading [V]. Arbitrageurs then take the pool's whole remaining value V_τ.
  - *Insider.* The vamp dev controls a thin token, so manipulation is cheap, and detecting the pair is subjective.
  - *If kept.* Reformulate as a terminal ratio at T with a seed of $25 or less (idea 7). Otherwise roadmap.
- C: **Good fit.**
  - *Why.* A frozen basket's average log-return is the smoothest, least jumpy metric in the brief, and it is terminal.
  - *Fix the metric.* `sum_growth` is undefined (sum of % changes, or growth of the summed MC?). In either version one 20× moonshot or one rug decides the market. Use the mean of clipped log-returns of 30-min TWAPs.
  - *AI.* Picking baskets at creation is exactly where AI belongs.
  - *Main risk.* Front-running the selection rule. Randomize creation time and take the start TWAP from before the announcement.
- D: **Mixed fit.**
  - *Path dependence.* "Hold MC > X for 6h" depends on the whole price path. It is decided at a random moment, and the AMM keeps trading a known outcome until `end_ts`.
  - *Wrong formula.* The brief's terminal lognormal formula misprices it: for driftless log-MC, P(touch) ≈ 2 × P(above at T).
  - *Jumps.* Micro-cap runners rug, which pushes LP losses above the paper's Gaussian figure.
  - *Selection.* "Top" needs a frozen, published selection rule.
  - *Fix.* Reformulate as terminal ("TWAP at T ≥ k × creation TWAP") with a small seed (ideas 5 and 6).
- E: **Worst fit.**
  - *Why.* "Will dev X's next launch bond within 6h" is a single surprise event controlled by the subject. The paper names one-off surprise events as the bad case for this AMM, and insider risk is maximal.
  - *Universe.* Devs rotate wallets, so who counts isn't well defined.
  - *Verdict.* Cut from the hackathon.
  - *Roadmap angle.* The bounty program's **Bet Vault v2** is a ready-made primitive for the brief's "dev commitment" idea: a separate `resolver` key, an allowlist of up to 8 keys, and a `void_bet_vault` refund if the resolver never acts [V].

### Market ideas (ranked)

#### 1. Graduation Pulse (short-window count)
- Question shown to users: "Will more than {line} pump.fun tokens graduate between 18:00 and 19:00 UTC?"
- Family: A
- Universe: Every mint whose pump.fun bonding curve completes and migrates, with a migration transaction whose block time is in [start, end). Each mint counts once. The launchpad set, program IDs and migrate-instruction discriminator are frozen in the spec (pump.fun only for v1; other launchpads only through a new spec).
- Metric + resolution rule:
  - N = number of distinct mints with a successful pump.fun migrate instruction, over slots from the first slot with `blockTime ≥ start` to the last slot with `blockTime < end`.
  - YES iff N > line. The line is always X.5, so there are no ties.
  - Evidence: the list of (mint, slot, signature) plus the script hash.
  - Fallback: if the indexer has a gap, the resolver re-derives the count from archival RPC (`getSignaturesForAddress` on the pump.fun program over the slot range). If the count is still unverifiable at end + 2h, resolve to the side the spec names in advance (NO = "not more than line").
- Window / duration: 15 min (demo), 1h (default), 6h or 24h (flagship). `end_ts` = window end, so trading closes when observation closes. Resolve at end + 2 min for confirmation and backfill.
- Line / opening price:
  - Line: negative-binomial forecast (same-hour 7-day baseline × regime factor); line = model median rounded to X.5.
  - `initial_price_bps` = round(10⁴ × P(N > line)), computed exactly because the count is discrete; typically 4,500–5,500.
  - Seed D = $50–200 mUSDC. L0 then follows automatically on-chain from D and the time left.
- Manipulation vectors + estimated cost to manipulate:
  - Pushing YES: self-graduating throwaway tokens. Each one means buying out a bonding curve. My rough estimate is tens of SOL of notional, partly recoverable, perhaps 5–20 SOL net loss each; Agent 4 should verify. Moving a 1h count by one standard deviation (≈6–10 graduations) then costs on the order of 50–200 SOL, far more than the most the pool can pay out (≤ D).
  - Pushing NO: suppressing other people's graduations is not practical.
- Insider risk: Low to medium.
  - pump.fun can change graduation rules mid-window; the frozen definition still resolves the market.
  - Large launch bots know their own schedule; the edge is capped by D.
  - The house resolves with its own key; mitigated by published evidence and a re-runnable script.
- Data needed + likely source:
  - Live UI: PumpPortal WebSocket migration events.
  - Resolver re-derivation: Helius webhooks/RPC on the pump.fun program.
  - Baselines: Dune for the last 7 days of hourly counts.
- Demo appeal (1–5): 4. The 15-min variant runs create → trade → resolve → claim inside the video.
- Build effort (S / M / L): M (migration indexer + negative-binomial model)
- Verdict: BUILD

#### 2. Blue-chip duel at the bell
- Question shown to users: "Will WIF outperform POPCAT between now and 20:00 UTC?"
- Family: B1
- Universe: Two mints, frozen at creation, from an allowlist: age ≥ 30 days, ≥ $5M pooled liquidity, ≥ 10k holders. AI may suggest rival pairs; the pair, pool set and handicap are frozen.
- Metric + resolution rule:
  - For each token X: r_X = ln(TWAP_X[end−30m, end) / TWAP_X[start−30m, start)).
  - TWAP is the USD price from the frozen pool set (largest pools by liquidity at creation, liquidity-weighted), sampled once per minute by slot time. Price is used instead of MC to avoid supply-change edge cases.
  - YES iff r_A − r_B > h (handicap h fixed at creation, default 0).
  - Evidence: per-minute pool reserve snapshots with slots, plus the script.
- Window / duration: 2h (demo) to 24h. The start TWAP window ends before creation is announced. `end_ts` = end.
- Line / opening price:
  - With h = 0 and zero drift, P0 = Φ(0) = 50%, so `initial_price_bps` = 5,000.
  - With a momentum or drift model, P0 = Φ((μ_A − μ_B − h) / (σ_ratio·√T)); choose h so P0 lands in 40–60%.
  - σ_ratio: EWMA of 1-min log-ratio returns × 1.2 to allow for fat tails.
  - pm-AMM fit: log-ratio random walk resolved at T, the AMM's design case.
- Manipulation vectors + estimated cost to manipulate:
  - Holding one token's 30-min closing TWAP up or down against arbitrage across all its pools. For $200M+ caps with $5M+ liquidity, a 2% move held for 30 minutes needs roughly $100k+ of slippage and inventory risk (rough estimate; Agent 2 should refine), far above a $100–300 seed.
  - Manipulating the start window is blocked by taking it before announcement and randomizing creation time.
- Insider risk: Medium. Team unlocks, exchange listings and KOL campaigns cause news jumps (higher LP loss), all capped by the seed.
- Data needed + likely source:
  - UI prices: Birdeye or Solana Tracker.
  - Resolver: pool-state snapshots from our Helius-fed indexer.
  - Re-run: anyone can rebuild prices from pool transaction history. RPC can't serve historical account state, so Agent 4 must confirm the exact recipe.
- Demo appeal (1–5): 5
- Build effort (S / M / L): M (price/TWAP pipeline, reused by ideas 3, 5 and 6)
- Verdict: BUILD

#### 3. Narrative basket race
- Question shown to users: "Will the AI basket beat the dog basket by 20:00 UTC tomorrow?"
- Family: C
- Universe: Two baskets of 5 mints each. AI proposes them at creation from narrative-tagged tokens with ≥ $1M liquidity, ≥ 2k holders and age ≥ 7 days. The mint lists are frozen in the spec.
- Metric + resolution rule:
  - Basket score = mean over members of clip(ln(TWAP_end / TWAP_start), −1.5, +1.5), using 30-min TWAPs.
  - The clip limits any single token to between about 0.22× and 4.5× (a rug counts at its clipped floor).
  - YES iff score_A > score_B.
- Window / duration: 24h (flagship), 4h variant. `end_ts` = end.
- Line / opening price:
  - P0 = Φ((μ_A − μ_B) / (σ_diff·√T)), with σ_diff from the members' realized covariance. Typically ~50%, so `initial_price_bps` ≈ 5,000.
  - pm-AMM fit: diversified and terminal, the closest to Gaussian score dynamics of anything in the brief.
- Manipulation vectors + estimated cost to manipulate: Flipping the result means moving 2–3 of 5 closing TWAPs at once, and the clip caps what one token can do. With the liquidity floors, the cost is the sum of per-token costs, far above the seed.
- Insider risk: Medium. Someone who learns the selection rule could position before basket inclusion. Mitigate by publishing the rule, randomizing creation time and taking the start TWAP from before the announcement.
- Data needed + likely source:
  - Tags and prices: Birdeye or Solana Tracker.
  - Narrative tagging: an LLM at creation only.
  - Verification: Helius.
- Demo appeal (1–5): 4 (shows "AI proposes, math resolves")
- Build effort (S / M / L): M (mostly a new spec on idea 2's pipeline)
- Verdict: BUILD

#### 4. Graduation quartile buckets (multi-outcome group)
- Question shown to users: "How many pump.fun graduations in the next 6h? Under 140 / 140–164 / 165–189 / 190+" (example numbers)
- Family: A (NEW variant: native multi-outcome)
- Universe: Same as idea 1.
- Metric + resolution rule:
  - Same count N as idea 1.
  - Buckets are half-open, non-overlapping integer intervals that cover every possible count.
  - Winning leg = the bucket containing N. Resolution: `resolve_group(winning_leg)` by our authority, then the permissionless `resolve_group_leg` cascade [V].
- Window / duration: 6h or 24h
- Line / opening price:
  - The program forces every leg to seed at 10,000/N bps (±1) [V]. Putting bucket edges at the model's quartiles makes the forced 2,500 bps equal to the model price; this is the only way to model-price a group.
  - The count is an integer, so choose edges that minimize max |P_i − 0.25| and accept ±3 percentage points.
  - Seed is per leg (e.g. 4 × $50).
- Manipulation vectors + estimated cost to manipulate: Same as idea 1 (faking graduations costs far more than one leg's seed).
- Insider risk: Same as idea 1.
- Data needed + likely source: Same as idea 1.
- Demo appeal (1–5): 3
- Build effort (S / M / L): M. The SDK has `flows.createGroup` and `flows.resolveGroup`. Between trades the leg prices can drift so they no longer sum to 1, because no on-chain rebalancing exists [V]. Accept the drift or add a keeper.
- Verdict: MAYBE (Day-5 stretch; strong "depth of pm-AMM integration" signal for the bounty at near-zero data cost)

#### 5. Fresh graduate at the bell
- Question shown to users: "Will $TOKEN (graduated 14:02 UTC) be worth at least $800k MC at 20:00 UTC (30-min TWAP)?"
- Family: D (NEW terminal replacement for "runner" touch markets)
- Universe: One mint chosen at creation by a frozen rule:
  - graduated within the last 6h;
  - pooled liquidity ≥ $50k;
  - ≥ 300 holders;
  - top-10 non-pool holders ≤ 30% of supply;
  - deployer wallet holds ≤ 5%.
- Metric + resolution rule:
  - MC_T = price TWAP over [end−30m, end) × total supply read from the mint account at end.
  - YES iff MC_T ≥ K. A rug sends price toward 0, so NO.
- Window / duration: 2–6h. `end_ts` = end.
- Line / opening price:
  - Choose K so P0 = Φ(ln(MC0/K) / (σ√T)) is about 0.5. This lognormal is exactly the pm-AMM's design model.
  - Use a deliberately high σ for fresh graduates.
  - `initial_price_bps` comes from the model.
  - Rug jumps make LP losses exceed the paper's figure, so seed ≤ $50–100.
- Manipulation vectors + estimated cost to manipulate: Cheap. Moving a ~$500k-cap token's 30-min TWAP by 30% plausibly costs a few $k (estimate), and the dev or a cabal can dump to force NO. The seed must stay well below that.
- Insider risk: High (dev, snipers and bundlers hold supply). The filters reduce the risk but don't remove it.
- Data needed + likely source:
  - Graduations: PumpPortal.
  - Holders and supply: Helius (`getTokenLargestAccounts`, DAS).
  - Prices: Birdeye or Solana Tracker.
- Demo appeal (1–5): 4
- Build effort (S / M / L): M (reuses idea 2's pipeline)
- Verdict: MAYBE (only with tiny seeds; great demo, weak manipulation story)

#### 6. Runner survival (terminal version of D)
- Question shown to users: "Will this week's top graduate still be worth at least half its Monday value on Sunday at 20:00 UTC?"
- Family: D
- Universe: One mint, frozen at creation: the highest 6h-TWAP MC among tokens graduated Monday 00:00 to Tuesday 00:00 UTC that pass idea 5's filters. The selection is published with evidence.
- Metric + resolution rule: YES iff the 6h TWAP MC ending at `end` is at least 0.5 × the 6h TWAP MC at creation.
- Window / duration: 5–7 days
- Line / opening price:
  - Threshold k = 0.5 (or another k) chosen from a drawdown/survival base-rate model, so P0 is 0.3–0.6. `initial_price_bps` comes from the model.
  - Terminal, so the AMM fit is acceptable; rugs make it jumpy.
- Manipulation vectors + estimated cost to manipulate: Holding a 6h TWAP up is expensive on a runner, but dumping to force NO is cheap for top holders. Medium overall.
- Insider risk: Medium to high (top holders)
- Data needed + likely source: Same as idea 5.
- Demo appeal (1–5): 2 (can't resolve during the hackathon)
- Build effort (S / M / L): S on top of idea 5
- Verdict: ROADMAP

#### 7. Vamp ratio at T (terminal B2)
- Question shown to users: "By 20:00 UTC tomorrow, will the vamp be worth at least 10% of the original (6h TWAP)?"
- Family: B2
- Universe: An (original, vamp) pair frozen at creation.
  - Candidates: tickers/names similar to a trending original, launched after it started trending.
  - AI proposes, then filters apply: liquidity ≥ $30k, ≥ 200 holders.
- Metric + resolution rule: YES iff the ratio of 6h TWAP MCs at `end` is at least 0.10.
- Window / duration: 24–48h
- Line / opening price: Threshold set from base rates of vamp/original ratios. The sample is small and calibration poor, so the opening price is wide-uncertainty.
- Manipulation vectors + estimated cost to manipulate: Very cheap on the vamp side (thin liquidity; the dev holds supply), plausibly $1–5k. Seed ≤ $25.
- Insider risk: Very high (the vamp dev)
- Data needed + likely source:
  - New-token stream (names, tickers): PumpPortal.
  - Prices: Solana Tracker or Birdeye.
  - Holders: Helius.
- Demo appeal (1–5): 4 (culture fit)
- Build effort (S / M / L): L (pair detection)
- Verdict: ROADMAP

#### 8. Dev bond vault
- Question shown to users: "Dev X staked 5 SOL that $TOKEN is still worth at least $100k (6h TWAP) in 72h. Take the other side?"
- Family: E (NEW mechanism: the bounty program's Bet Vault v2)
- Universe: One dev wallet and one mint it launched.
  - The dev commits a YES stake into `initialize_bet_vault`, with resolver = our resolver key and `void_grace_secs` set so everyone is refunded if the resolver never acts.
  - The public commits on NO.
- Metric + resolution rule: YES iff the 6h TWAP MC at `end` is at least $100k.
- Window / duration: 72h
- Line / opening price: Launch odds come from the stake ratio, not a model, which breaks principle 8 unless the house seeds a model-priced counter-stake. Only the `lp_bps` share of the pot becomes an AMM [V].
- Manipulation vectors + estimated cost to manipulate: The dev controls the outcome by design. This is a commitment device (the dev loses the stake on a rug), not a forecast.
- Insider risk: Maximal by design
- Data needed + likely source:
  - Dev wallet history: Helius.
  - Launch events: PumpPortal.
- Demo appeal (1–5): 3
- Build effort (S / M / L): M–L
- Verdict: ROADMAP

### My top 3 for the hackathon
1. **Graduation Pulse (#1).**
   - Textbook pm-AMM fit: a count that behaves like a Gaussian score and is settled at T.
   - One data source (pump.fun migrations).
   - The 15-min variant runs a full create → trade → resolve → claim cycle inside the demo.
   - Faking graduations costs far more than the pool can pay out.
   - The evidence is a plain list of signatures anyone can re-check.
2. **Blue-chip duel at the bell (#2).**
   - The shareable "wow" market.
   - Opens at ~50% by construction.
   - A log-ratio settled at T is the AMM's design case.
   - Deep liquidity makes manipulation expensive.
   - Builds the price/TWAP pipeline that #3 and #5 reuse.
3. **Narrative basket race (#3).**
   - Shows "AI proposes, math resolves" at creation.
   - The smoothest, most Gaussian metric of all.
   - Mostly a new spec on #2's pipeline.
   - **Stretch (Day 5, only if on schedule):** #4, quartile buckets on #1's data, for native multi-outcome markets and bounty "depth" at near-zero extra data work.

### Red flags in the brief
- **The pm-AMM candidate is wrong.**
  - Evidence chain: the bounty links the docs at `predict-pm-amm.dev`, which point to `sparkfun-labs/pm-amm` and program `GV1FMG…` [V].
  - `Mattdgn/pm-amm` (devnet `8V872…`) is the April-2026 ancestor. Its GitHub source (a 6-direction `swap`, first deposit hard-wired to 50/50) doesn't match its deployed binary or published IDL (`mint_pair`, `swap_yes_no`, `initial_price_bps`) [V], so what is deployed can't be audited or rebuilt.
  - Building on it would probably also fail the bounty's "uses the $PREDICT pm-AMM" eligibility test.
- **"Helper that suggests L0 from a budget and sigma" is only half true.**
  - `suggest_l_zero(budget_usdc, sigma_bps)` exists, but sigma only sets a warning flag. It returns L0 = budget / (φ(0)·√T), valid for P = 0.5 only [V].
  - The L0 actually used is set at the first deposit from (deposit, time left, seed price): L0 = D / (max(c_x, c_y)·√(T−t)) [V].
  - This matches the paper: price dynamics don't depend on σ.
  - So the pricing engine sends exactly **two numbers** on-chain per market: `initial_price_bps` and the seed deposit D. Drop sigma from the L0 design. "Budget = f(manipulation cost)" is the right rule.
- **"pm-AMM is binary" is outdated.**
  - The bounty implementation has multi-outcome group markets: 2–32 binary legs, each seeded at 10,000/N bps, with the winning leg cascade-resolved [V].
  - Quartile buckets make the forced equal seed equal to the model price.
- **"LPs aren't wiped out" is optimistic.**
  - Under the paper's assumptions the dynamic-pm-AMM LP still ends with half its initial wealth in expectation (E[W_T] = W0/2) [V].
  - The 2% fee on the USDC leg goes 50/50 to the protocol DAO and the market creator, **not to LPs** [V].
  - As both LP and creator, the house expects to lose about D/2 per market and earn 1% of volume, so it breaks even at roughly 50 × D of volume [I]. The pitch should say this plainly.
- **No early resolution, no trading halt, no VOID, no correction** [V]. Swaps run until `end_ts`, and `resolve_market` requires now ≥ `end_ts`, is one-shot and final. Consequences:
  - trading must close when observation closes (`end_ts` = window end; any finality buffer goes after `end_ts`);
  - touch ("crossed X") markets hand the remaining pool value to arbitrageurs as soon as they are decided;
  - every spec needs a deterministic fallback outcome;
  - since a mistake can't be undone, the resolver must dry-run and cross-check before signing.
- **Pricing doesn't match resolution for "sustained crossing" markets.**
  - The terminal lognormal formula in §4 prices "MC at T > K", not "MC ≥ K continuously for N minutes at any time in the window" (principle 4).
  - For driftless paths, the probability of ever touching the barrier is about twice the terminal probability; the sustained-duration rule pulls it back down.
  - Either price with a first-passage Monte Carlo on the exact rule, or make the rule terminal (TWAP at T).
- **Bounty fine print** [V]:
  - the $1,000 is an investment, not a grant;
  - "no winner" is possible;
  - **traction carries the most weight** ("real on-chain users, trades, volume, and fees on the pm-AMM");
  - the pm-AMM must be core to the product, not a mock.

  Devnet-only traction may score low. The same program ID runs on mainnet with real USDC [V], but whether to run real-money memecoin markets is a legal/product decision for Luka, not for agents.
- **The "≤3 min video" requirement is not on the hackathon page.** The page asks for at least one link (GitHub, live demo or video) and doesn't specify devnet vs. mainnet [V]. Spark's builder kit stresses a deployed URL judges can use in one tap, via burner wallets [V].
- **Compute is heavy** (measured on devnet today) [V]:
  - swap: 514k–616k CU;
  - deposit: 425k;
  - create: 127k;
  - create + deposit: ~552k;
  - resolve: ~9k.

  That means one swap per transaction, an explicit compute limit of about 800k on custom transactions, and little headroom for wrapping swaps in a CPI.
- **The program is shared, busy and upgradeable** [V]:
  - 1,000 transactions on the devnet program in ~2h13m today;
  - the public devnet RPC throttled my reads;
  - `fetchAllMarkets()` returns every team's markets, so filter by `authority`;
  - a single key (`ETGKSF…`) can upgrade the program mid-hackathon.
- **Devnet SOL and test-USDC budgets** [V]:
  - about 0.028 SOL per market (create + deposit), and that rent can't be reclaimed because no instruction closes a market;
  - Spark's faucet gives 1,000 mUSDC per claim, 1 claim per wallet per hour, 5 per IP per day.

  Plan the seed budget early.
- **Metadata limits** [V]: the on-chain market name is 1–64 bytes, and YES/NO token names are cut to 32 bytes ("YES - <name>"). The full question must live off-chain, committed to by the spec hash.

### Appendix: pm-AMM scouting report

#### A. Bottom line
- **What to use.** Build on `sparkfun-labs/pm-amm`, program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, through `@pm-amm/sdk@0.2.0` (pin it), with Spark's devnet mUSDC as collateral. Do not use `Mattdgn/pm-amm` / `8V872…`.
- **v1 needs no Anchor program.** The resolver hot key:
  - creates each market and so becomes its `authority`;
  - seeds it;
  - resolves it;
  - collects the 1% creator fee.

  "Frozen at creation" is made provable without Rust: `market_id` is derived from the spec hash, and a Memo in the creation transaction commits to the full hash.
- **What we build:**
  - spec → market binding;
  - resolver + evidence publishing;
  - house-LP lifecycle (seed, sweep, recycle);
  - price indexer (the program emits no trade events);
  - trade UI (fees, compute budget, burner wallets plus Solflare).
- **Top integration risks:**
  - an upgrade of the shared program;
  - compute budget;
  - devnet RPC and SOL limits;
  - early-decided markets draining house liquidity;
  - no VOID outcome.

#### B. Which pm-AMM the bounty refers to [V]
1. **Hackathon page** (`https://hackathons.solana.com/hackathons/perps-and-prediction-markets`, fetched 2026-12-02).
   - Bounty: "Best use of the pm-AMM by PREDICT Spark", $1,000. Brief: build a product that uses the $PREDICT pm-AMM as a core part of how it works.
   - Links: docs `https://predict-pm-amm.dev/`, X `@Predict_PM_AMM`, Spark `https://justspark.fun/`.
   - Criteria, highest weight first: traction (on-chain users, trades, volume, fees) > why pm-AMM rather than order book / LMSR / CPMM / parimutuel > narrative > depth of integration > works end to end > standalone potential.
   - Prize: a $1,000 investment plus Spark support to raise up to $25k on Backable. "No winner" is possible. Funded via $PREDICT futarchy proposal #002.
   - Main track: $50k across 6 prizes ($9,900 down to $7,100); submissions close 2026-12-08 16:00 ET; judging through 2026-12-15; judges include World, Phoenix and Solflare.
2. **Docs site** (`https://predict-pm-amm.dev/`):
   - repo `https://github.com/sparkfun-labs/pm-amm`;
   - program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` on mainnet and devnet;
   - 34 instructions, SDK `@pm-amm/sdk`, builder kit `/hackathon.md`;
   - authors @Mattdgn and @EwanSpark;
   - stated limits: centralized resolution, single-key upgrade authority, no audit.
3. **Repo** `sparkfun-labs/pm-amm`:
   - MIT; created 2026-09-19; last push 2026-10-15 (`d5b407b`); release v0.2.0 on 2026-09-24.
   - `declare_id!("GV1F…")` at `anchor/programs/pm_amm/src/lib.rs:36`, with 34 instructions at `lib.rs:38-351`.
   - The IDL `idl/pm_amm.json` has address `GV1F…`, 34 instructions, and a single event, `LZeroSuggestion`.
4. **On-chain** (read-only RPC, 2026-12-02):
   - Devnet: program executable; programdata `4wBVEijk6s6F9NuYmTRxbMWPfAaFXRsNq54haAf88piF`, 1,532,629 bytes; upgrade authority `ETGKSFc7KMu32foPegEGiqFiDX3B2bPXhiFhvm8K7R6Y`; last deploy slot 511,269,300.
   - Mainnet: same programdata address; upgrade authority `2TBg1fasPKnBczbtJpvD6LmEUxNnCoigTDQHB3VnUpv7`; last deploy slot 457,158,853, matching the 2026-10-15 upgrade in `MAINNET.md:35`.
5. **npm** `@pm-amm/sdk`:
   - latest 0.2.0 (2026-09-24), MIT;
   - peer dependencies: `@solana/web3.js ^1.98.4`, `@anchor-lang/core ^1.0.1`, `@solana/spl-token ^0.4.14`.

#### C. The brief's candidate, `Mattdgn/pm-amm` [V]
- **Origin.** The original build for the earlier $PREDICT hackathon on Spark: its own `CLAUDE.md` gives a deadline of 2026-04-26. MIT, 47 stars, last push 2026-05-25. Devnet program `8V872cTKfH1gC5zBvQhrQN2DXSmRNokPPjPsBE46MZNj`.
- **The GitHub source doesn't match the deployed program.**
  - Source: `anchor/programs/pm_amm/src/lib.rs` has 10 instructions, including a 6-direction `swap` and `initialize_market(market_id, end_ts, name)`. The first deposit is hard-wired to P = 0.5 (`instructions/deposit_liquidity.rs:74`).
  - Published IDL: `idl/pm_amm.json` (commit `4da7aae`, "sync public IDL with Sprint 20 build") has 11 instructions, including `mint_pair`, `swap_yes_no` and `initialize_market(…, initial_price_bps: u16)`.
  - Deployed binary (last deploy slot 458,322,526) contains the strings `Instruction: MintPair`, `Instruction: SwapYesNo` and "Initial price must be between 0.01 and 0.99 (100 to 9900 bps)".
  - So the deployed program is "Sprint 20" while the GitHub source is "Sprint 17". The Spark fork's README says the Sprint 20 source "isn't published yet" (`README.md:107`).
  - Its own frontend still uses the old IDL (`app/src/lib/pm_amm_idl.json`, `.swap(...)`).
- **Still in use.** Another team's wrapper program `7V8txr6QSyTcLnan1Mz3YSNgAn84NPg8sZfssTYoZjZJ` called it through CPI today: `CreateOptimisticMarket` → `InitializeMarket`, and `ExecuteSettlement` → `ResolveMarket`, 09:42–12:17 UTC.
  - This proves the "our program's PDA is the market authority" pattern works.
  - [I] A competitor is probably building an optimistic-resolution layer.
- **Verdict:** do not build on it.

#### D. Capability matrix: `sparkfun-labs/pm-amm` (program `GV1F…`)
File paths are relative to `https://github.com/sparkfun-labs/pm-amm/blob/main/` (commit `d5b407b`); `ix/` means `anchor/programs/pm_amm/src/instructions/` and `src/` means `anchor/programs/pm_amm/src/`.

| Capability | What it does | Evidence | Status |
|---|---|---|---|
| Market creation | `initialize_market(market_id: u64, end_ts: i64, name ≤ 64 B, initial_price_bps: u16)`. Permissionless. PDAs: `["market", id_le]`, `yes_mint`, `no_mint`, `vault`. Creates Metaplex metadata for the YES/NO tokens. | `src/lib.rs:47-55`, `ix/initialize_market.rs:20-85` | V |
| Duration | Longer than 300 s, at most 50 years | `ix/initialize_market.rs:109-124` | V |
| Initial price | 100–9,900 bps (1–99%); 0 means legacy 50/50. Applied at the first deposit, so create and seed in one transaction. | `ix/initialize_market.rs:114-133`, `ix/deposit_liquidity.rs:73-90` | V |
| L0 | Set automatically at the first deposit: L0 = D / (max(c_x, c_y)·√(T−t)), so the larger reserve equals the deposit and the winning side is fully backed. Later deposits add L0 at the current price; LP shares are proportional to the L0 added. | `ix/deposit_liquidity.rs:73-125`, `src/pm_math.rs:666-694` | V |
| `suggest_l_zero` | View-only instruction that emits an event; inputs `(budget_usdc, sigma_bps)`. Returns L0 = budget / (φ(0)·√T), valid at P = 0.5 only. Sigma only sets `warning_high_sigma` (above 20,000 bps); `warning_short_duration` fires under 1 day. Easier to compute off-chain with the SDK math. | `ix/suggest_l_zero.rs:26-58` (L0 at :38, sigma at :48) | V |
| Time decay | L_eff = L0·√(T−t), with T−t in seconds | `src/pm_math.rs:334-341` | V |
| Curve | Invariant: (y−x)Φ((y−x)/L_eff) + L_eff·φ((y−x)/L_eff) − y = 0. Price: P = Φ((y−x)/L_eff). Pool value: V = L_eff·φ(Φ⁻¹(P)). Prices bounded to [0.0001, 0.9999]. | `src/pm_math.rs:55-56, 343-377` | V |
| LP value release over time (paper's dC_t) | Permissionless `accrue`; released YES+NO are tracked per LP share. `claim_lp_residuals` works any time, including after resolution. | `src/lib.rs:80-90`, `src/accrual.rs:173` | V |
| LP deposit | Permissionless: anyone can add liquidity to any market until `end_ts`. | `ix/deposit_liquidity.rs:59-66` | V |
| LP withdraw | Before resolution only. Burns shares and returns YES+NO in proportion (not USDC); `redeem_pair` then turns matched pairs into USDC. After resolution, LPs use `claim_lp_residuals` then `claim_winnings`. | `ix/withdraw_liquidity.rs:58-87` | V |
| Trading | `swap` in 6 directions (USDC↔YES, USDC↔NO, YES↔NO) with a `min_output` slippage guard. Blocked once resolved and from `end_ts` on. | `ix/swap.rs:34-49, 143-148, 171` | V |
| Fees | 2% of the USDC leg, split 50% to the protocol DAO `4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph` and 50% to the creator (= `market.authority`). YES↔NO swaps are free. Nothing goes to LPs. | `ix/swap.rs:1-31, 99-111, 241-307` | V |
| Resolution | `resolve_market(Yes or No)`. The signer must be `market.authority`, i.e. whoever signed `initialize_market`. Only when now ≥ `end_ts`; only once; final (no dispute, void or correction). Triggers a final accrual. | `ix/resolve_market.rs:10-50`, `ix/initialize_market.rs:137` | V |
| Our resolver as authority? | Yes: let the resolver key create the market. It also pays rent (`payer = authority`). Alternatively, our own wrapper program's PDA via CPI; the PDA must be system-owned and hold lamports so it can pay. | `ix/initialize_market.rs:23-33`; devnet logs of `7V8tx…` | V (key) / I (PDA on `GV1F…`) |
| Claim / redeem | `claim_winnings`: after resolution, burns winning and losing tokens, pays 1 collateral per winning token, and closes empty token accounts. `redeem_pair`: 1 YES + 1 NO → 1 collateral at any time. | `ix/claim_winnings.rs:62-189`, `src/lib.rs:92-95` | V |
| Collateral | Any classic SPL Token mint; YES/NO tokens copy its decimals. Token-2022 isn't supported (the program takes `Program<Token>`). | `ix/initialize_market.rs:35-58, 83` | V / I (Token-2022) |
| Devnet test USDC | Spark's mUSDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (6 decimals). Faucet: `POST https://pm-amm-devnet.vercel.app/api/faucet`, 1,000 mUSDC per claim, 1 per wallet per hour, 5 per IP per day, optional SOL drip (also funds users' burner wallets). | `HACKATHON.md:12-46`, `DEVNET.md:17-20, 83-92` | V |
| Our own test mint | Works, since any SPL mint is accepted. But every swap needs the DAO's token account for that mint (`dao_usdc.owner == PROTOCOL_DAO`), which we would have to create. Our volume would then be in a non-standard unit. | `ix/swap.rs:99-105` | V / I |
| Multi-outcome | Group markets of 2–32 legs. Each leg is seeded at 10,000/N bps (±1) and shares the group's authority and `end_ts`. `resolve_group` is authority-only; `resolve_group_leg` cascades permissionlessly; `cancel_group_market` resolves every leg No. | `src/lib.rs:119-163`, `README.md:99-103` | V |
| Commitment and bet vaults | Crowd-funded launch. Bet Vault v2 adds a separate `resolver` key, an allowlist of up to 8 keys, and `void_bet_vault`, which refunds everyone after `end_ts + void_grace_secs`. | `src/lib.rs:165-349` | V |
| Events | Only `LZeroSuggestion`. There are no trade or resolve events, so prices must be indexed from account state or transaction logs. | `idl/pm_amm.json` | V |
| Account sizes | Market: 443 B, fixed (`fetchAllMarkets(443)` skips old layouts). LpPosition: 145 B. | `src/state.rs:98-125, 245`; `HACKATHON.md:135` | V |
| SDK | `PmAmmClient` with `send.*` (adds the compute-budget instruction and creates missing token accounts), `ix.*` (34 instruction builders), `flows.*` (group orchestration) and `@pm-amm/sdk/math` (offline quotes). `send.createMarket` uses random 48-bit market IDs. | `packages/sdk/README.md`, `packages/sdk/src/send.ts:54` | V |
| Audit and upgrades | Not audited. Single-key upgrade authority on both clusters. | `predict-pm-amm.dev`, `MAINNET.md:6-24` | V |

#### E. Paper vs. implementation
- **What the paper says.** My fetch of `paradigm.xyz/2024/11/pm-amm` didn't render the formulas, so I checked them against the repo's transcription in `doc/wp-para.md`:
  - The score Z_t is a Brownian motion with volatility σ, and P_t = Φ(Z_t / (σ√(T−t))). **The price dynamics don't depend on σ** (`wp-para.md:134-152`).
  - Dynamic invariant with L_t = L0·√(T−t) (`wp-para.md:58, 292-315`).
  - LVR_t = V_t / (2(T−t)), so expected LVR per unit time is constant at V0/(2T).
  - LP wealth: W_t = V_t + C_t with dC_t = −(L̇/L)·V_t dt, giving **E[W_T] = W0/2** (`wp-para.md:226-348`).
- **Implementation matches the paper** for:
  - reserves, price, pool value and invariant (`pm_math.rs:343-377`);
  - L_eff (`pm_math.rs:334-341`);
  - dC_t accrual (`accrual.rs`).

  The README reports Monte Carlo checks (E[W_T]/W0 = 0.518 over 500 runs). I didn't re-run them; executing repo code was out of scope.
- **Extensions beyond the paper:**
  - arbitrary seed price;
  - full-backing calibration (L0 from the larger reserve rather than V(P));
  - 2% fee;
  - group, vault and bet instructions.

  [I] The paper assumes no fees. With a 2% fee, arbitrage triggers less often, so LVR is lower and prices go staler between trades.
- **Paper caveats that matter for us** [V, paraphrased]:
  - it suits markets that look like Gaussian score dynamics (frequent, small increments; the paper contrasts basketball with soccer and one-off shocks);
  - it ignores fees and MEV recapture;
  - without fees the AMM always loses to arbitrage.

  This drives the family ranking above.

#### F. Measured on devnet/mainnet today (2026-12-02, public RPC)
- **Compute per instruction:**

  | Instruction | CU |
  |---|---|
  | `Swap` | 513,526 / 513,532 / 550,407 / 601,335 / 615,873 |
  | `InitializeMarket` | 127,193 (the two Metaplex CPIs are ~89k of it) |
  | `DepositLiquidity` | 424,712 |
  | `ResolveMarket` | ~8,920 |
  | `InitializeGroupMarket` | 16,234 |

- **Cost.** One create + first-deposit transaction cost the payer 0.0278 SOL: rent for the market, mints, vault, metadata and LP position, plus the 5,000-lamport fee. There is no close-market instruction, so this rent is sunk.
- **Activity.**
  - Devnet: the last 1,000 signatures on `GV1F…` span 18:52–21:05 UTC today, all successful. Several swap transactions carry Memo instructions [I: apps tagging their traffic for attribution].
  - Mainnet: 135 signatures in total since 2026-06-04, the newest on 2026-11-21. There's little existing traction to compare against.
- **Self-hosting is costly** [I]. Deploying our own copy on devnet would need about 10.7 SOL of program rent (1.53 MB at the observed ~6,960 lamports/byte) and would lose bounty attribution.

#### G. What we must build ourselves
**Not needed:** AMM math, collateral vault, YES/NO tokens, claims, LP accounting, quotes (the SDK's math covers them).

**Needed:**
1. **Spec → market binding** (S).
   - `market_id` = first 48 bits of sha256(canonical spec JSON). That matches the size of the SDK's random IDs, so collisions with other teams are negligible; still check the PDA is unused.
   - Use the `ix.initializeMarket` + `ix.depositLiquidity` builders, not `send.createMarket`, which picks a random ID.
   - In the same transaction, add a Memo `ror:v1:spec:<sha256>` plus the spec URL.
   - Anyone can then recompute the market PDA from the spec. Create first and publish after; the commitment is in the same atomic transaction.
2. **Pricing → on-chain parameters** (S). The pricing engine outputs only:
   - `initial_price_bps`: rounded and clamped to 100–9,900; skip any market whose P0 falls outside about 0.15–0.85;
   - seed D (USDC) = min(treasury cap, α × C_manip) with α ≈ 0.1–0.25, where C_manip is the cost to move the underlying enough to flip the outcome.

   L0 follows on-chain, and σ isn't used.
3. **Resolver** (M).
   - Evaluate the spec after window end plus a finality buffer.
   - Build evidence JSON (slots, signatures, script hash) and publish it (GitHub or IPFS).
   - Send `resolve_market` with a Memo `ror:v1:resolve:<evidence sha256>`.
   - Make it idempotent with retries.
   - Run two independent evaluations before signing, because resolution can't be corrected.
4. **House-LP lifecycle** (S–M).
   - Seed each market.
   - After resolution: `claim_lp_residuals` → `claim_winnings` → reuse the recovered mUSDC.
   - Track per-market P&L (LVR paid vs. creator fees earned). That is a strong number for the pitch.
5. **Indexer and price history** (M).
   - No trade events exist, so `accountSubscribe` on our market PDAs, decode the reserves, and compute P with the SDK math.
   - Use `logsSubscribe` for volume, and store everything in Postgres.
   - List our markets with a `memcmp` filter on `authority` at offset 8.
6. **Trading UI** (M).
   - `send.swap` takes raw units.
   - Quote on 0.98 × amountIn to account for the fee; set `min_output` for slippage.
   - Handle token-account creation and the compute limit.
   - Support burner wallets (Spark's kit plus its faucet's "player" role) and the Solflare adapter.
   - Show the model's fair value next to the AMM price, and warn about thin liquidity in roughly the last 10% of each window.
7. **Optional thin Anchor program** (L for us; Day 5 only if ahead).
   - A PDA becomes the market authority; `propose_resolution(outcome, evidence_hash)` opens a challenge window; `finalize` CPIs into `resolve_market`; the program stores the spec hash.
   - Adds credibility and bounty "depth", but costs Anchor 1.0 toolchain time. Precedent exists (`7V8tx…`).
   - Recommendation: roadmap unless days 1–4 finish early.
8. **Optional keeper**, only if idea 4 ships, to keep the group legs summing to about 1.

#### H. Integration risks for a 6-day build
| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| 1 | Spark upgrades the shared program mid-hackathon (single key), changing layout, IDL or fee accounts | Low–Med | High | Pin `@pm-amm/sdk@0.2.0` and vendor the IDL. Run a daily smoke test on a 5-min market (create → swap → resolve → claim). Watch the programdata deploy slot (511,269,300 today). Contact @mathis_btc on Telegram. |
| 2 | Swaps cost 0.5–0.62M CU | Certain | Med | Use `send.*` or set a compute limit of about 800k. One swap per transaction; budget CU for any CPI. |
| 3 | Devnet RPC limits and congestion (the public endpoint throttled my reads) | High | Med | Use the Helius developer plan (free for participants) or OrbitFlare. Prefer subscriptions to `getProgramAccounts` polling; back off on errors. |
| 4 | Not enough devnet SOL or mUSDC | Med | Med | Budget ~0.03 SOL per market and get SOL early. Plan seeds around the faucet caps (40 markets × $100 = 4,000 mUSDC). Ask the organizers; fall back to our own mint. |
| 5 | Early-decided (touch) markets drain house liquidity | High for touch markets | Med | Prefer terminal metrics; use smaller seeds for path-dependent ones; always set `end_ts` = observation end. |
| 6 | No VOID outcome; resolution is final | Med | High | Every spec names a fallback outcome. Two independent evaluations, and evidence published before signing. |
| 7 | Toolchain friction: `@anchor-lang/core` is CommonJS under ESM, duplicate web3.js copies, Buffer polyfill, human vs. raw units | Med | Low | Follow the gotchas in `HACKATHON.md` §6: one copy of web3.js, `.cjs` for scripts. |
| 8 | A third party deposits liquidity (permissionless), raising L0 and the amount an attacker could extract above our cap | Low | Med | Monitor `total_lp_shares` against our own shares and flag the market in the UI. Resolution is unaffected. |
| 9 | Bounty attribution and traction | Med | Med | Use only `GV1F…` with Spark's mUSDC. Memo-tag every transaction. Publish a dashboard of our markets and volume. Never count house test trades as traction. |
| 10 | Near expiry the pool is thin, so the AMM price is noisy and cheap to push in the last minutes | High | Low | Doesn't affect resolution. Show the model's fair value and label the final minutes. |

#### I. Suggested on-chain integration schedule (relative days)
- **Day 1:** Devnet spike script: create a market at the model's P0 with a seed, swap, wait 5 min, resolve, claim, sweep the LP. Record CU and SOL. Lock in Spark mUSDC as collateral.
- **Day 2:** Spec-hash market IDs plus Memo commitment, the Postgres registry, and indexer subscriptions.
- **Day 3:** Resolver, evidence publishing and LP recycling. 15-min graduation markets run unattended.
- **Day 4:** Trading UI (burner wallets and Solflare), price chart, claim flow.
- **Day 5:** Duel and basket templates, plus a stretch goal (group buckets or the Anchor wrapper). Full demo dry-run.
- **Day 6:** Freeze, record the video and submit before 16:00 ET.

#### J. Sizing intuition for the pricing engine [I, derived from the formulas above]
- **Seed.** At a 50% seed price, the pool value V0 equals the deposit D. At other seed prices, the larger reserve equals D.
- **Expected LP cost.** About D/2 over the market's life (paper; Gaussian dynamics, no fees). The 1% creator fee offsets it at roughly 50 × D of volume.
- **Cost to push the AMM from 50% to 60%:** ≈ 0.35 × D × √((T−t)/T), plus the 2% fee. That's about $35 at open for a $100 seed, and about $17 with a quarter of the time left.
- **Most an informed or manipulating trader can take from the pool at time t:** V_t = L0·√(T−t)·φ(Φ⁻¹(P_t)) ≤ D·√((T−t)/T), before fees and assuming no third-party LPs.
  - Other traders' bets don't raise this cap, because every trade is against the pool.
  - So principle 6 reduces to one rule: **D ≤ α × (cost to move the underlying enough to flip the outcome)**.

#### K. Sources
- Hackathon page and bounty: https://hackathons.solana.com/hackathons/perps-and-prediction-markets
- Hackathon news coverage: https://solanacompass.com/news/solana-perps-and-prediction-markets-hackathon-offers-51k-as-superteam-and-coingecko-open-the-long-tail-hackathon
- $PREDICT pm-AMM docs: https://predict-pm-amm.dev/
- Bounty implementation: https://github.com/sparkfun-labs/pm-amm (commit `d5b407b`). Files read: `README.md`, `HACKATHON.md`, `DEVNET.md`, `MAINNET.md`, `src/lib.rs`, `src/state.rs`, `src/pm_math.rs`, the `instructions/*.rs` files cited above, `idl/pm_amm.json`, `packages/sdk/README.md`, `packages/sdk/src/send.ts`, `doc/wp-para.md`.
- SDK: https://www.npmjs.com/package/@pm-amm/sdk (registry metadata)
- Brief's candidate: https://github.com/Mattdgn/pm-amm (commit `3faa955`). Files read: `README.md`, `CLAUDE.md`, `CHANGELOG.md`, `src/lib.rs`, `src/state.rs`, `instructions/{initialize_market,deposit_liquidity,resolve_market}.rs`, `idl/pm_amm.json`, `app/src/lib/pm_amm_idl.json`.
- Paper: https://www.paradigm.xyz/2024/11/pm-amm (Moallemi & Robinson, Nov 2024), cross-checked with the repo's `doc/wp-para.md`.
- On-chain: read-only `getAccountInfo`, `getSignaturesForAddress` and `getTransaction` calls on `api.devnet.solana.com` and `api.mainnet-beta.solana.com` for `GV1F…`, `8V872…` and their programdata accounts, 2026-12-02.
