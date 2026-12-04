## Agent: Degen / trader (Agent 1)

> Lens: what would trenchers actually bet on, screenshot for X and open every day? Main conclusion: **the product is called "Rug or Run", so the flagship has to be a per-token "rug or run" market that every runner gets automatically.** Aggregate count markets (family A) are the trust anchor and the judges' slide, but they are not what gets shared. Ticker-level markets (runners, vamps, duels) are what gets shared. Cashtags in the title, 1h-24h windows, a pick-a-side UI.
>
> Context checked on 2026-12-02 (web): PumpMarket is already live on mainnet with ~1h parimutuel "will X graduate" markets and has announced MC-milestone and price-decline markets. Pump.fun's Predict (Polymarket, live since Nov 16) includes 5-min BTC up/down markets, and pump.fun extended Callout Rewards to prediction positions. Implication: "will X bond" / "will X hit $1M" is me-too. First-passage "rug or run", vamp flips, model pricing and sustained, evidence-backed resolution are not. Sources are linked under Red flags.

### Critique of existing families
- **A (Trenches pulse):** This is the most manipulation-resistant family and the trenches' "macro index": the "trenches are back / trenches are dead" discourse runs on bond counts. Problems through a degen lens. (1) Nobody holds "the bond count", so it reads as academic: respected, rarely shared. It needs vibe framing ("Trench Pulse", "Trench Weather") and a daily cadence people check like a score. (2) 24-48h windows are an eternity in the trenches. Add an hourly "pulse" so something resolves every hour, which is also the only way to show a live resolution in a 3-min video. (3) The second example ("tokens holding $1M for 1h+ in 48h") is better content than raw bonds ("it's a 6-runner day"), but do it per UTC day, not 48h. (4) Hidden cheap attack that real trenchers know: **finishing the "final stretch"**. Buying out the last 5-15% of curves that are already 85-95% complete pulls bonds forward into the window at near-zero or even positive EV, because migration pops are common. So hourly bond counts are cheap to inflate. Keep hourly open interest tiny, and make the daily ladder the flagship. (5) Launchpad rule changes (the 6.7% spike) are real: freeze program IDs in the spec and resolve on those only.
- **B1 (Duel):** "Pick a side" is the single most shareable format (sports-style, tribal, a two-ticker card). But WIF vs POPCAT is CT-majors, not trenches. Established memes mostly track SOL beta, so the duel is a narrative-free coin flip. The trench-native version is **today's runners head-to-head** ("Fight Night", fixed 20:00 UTC expiry), restricted to pairs with MC within ±50% of each other so it's a fair fight. Whale-of-one-side is real for small caps: use 1h TWAP, liquidity floors on both sides, and small caps. Ratio markets are denomination-free (no SOL/USD oracle), which is a plus. Near-free to build once a per-token MC engine exists.
- **B2 (Vamp):** This is **the most trench-native family in the brief.** "The vamp flipped the OG" is a recurring X storyline, and ticker wars and CTO-vs-original fights are daily culture. Two fixes. (1) "50% of the OG's MC within 48h" is an arbitrary line. The native question is the **flip** (ratio ≥ 1), and it prices like a lottery ticket (2-15%), which degens love. (2) Don't do fuzzy similarity for detection. An exact match on the normalized ticker (NFKC, uppercase, strip `$`, confusable map) is deterministic and catches most vamps. AI may propose name/meme-similar pairs only for a fixed-pair variant at creation. Risk: vamp devs control thin tokens, so require the contender to be migrated with a liquidity floor, and only list OGs with MC ≥ $2M (flipping a big OG costs real money).
- **C (Narrative of the day):** Metas are real trench vocabulary ("cat szn", "AI meta", "political meta") and this is the cleanest showcase of "AI proposes at creation". But "sum_growth" of a basket is academic and dominated by its most volatile member. Use the **median log-return of a frozen top-5 per meta**, built from recent runners rather than established tokens (established tokens = SOL beta again). Lower virality than ticker markets. Worth shipping as a spec-only stretch because it reuses the per-token MC engine.
- **D (Runner of the week/month):** Week and month are far too slow, and "top" is undefined. Fix both by turning D into the core product: a **deterministic ranking rule** picks the top runners every hour, and each gets its own short-dated "Rug or Run" first-passage market (idea #1). "% gains on micro-caps are noise" is solved by multiplier barriers on tokens ≥ $1M MC with liquidity and concentration filters.
- **E (Best devs):** Cut from the build entirely, not "tiny capped". (1) Nobody outside a few serial-dev watchers recognizes dev wallets, so it isn't shareable. (2) "Will dev X's next launch bond within 6h" is fully insider-controlled (self-bonding costs roughly 15-20 SOL net) and is literally PumpMarket's existing product. (3) 223k deployer wallets/month means wallet rotation makes "dev identity" meaningless. Keep only the **dev/KOL commitment** idea as roadmap, redesigned so the insider can never profit from rugging (idea #8).

### Market ideas (ranked)

#### 1. Rug or Run (every runner gets a market)
- Question shown to users: "$TICKER @ $3.2M: RUNS to $6.4M or RUGS to $1.6M first? (24h)"
- Family: NEW (replaces D; token-level)
- Universe: One mint per market. Every hour at :00 the generator runs a deterministic candidate filter over tokens from frozen launchpad program IDs (pump.fun bonding curve to PumpSwap; optionally LetsBonk). A token is a candidate if it is migrated, age < 72h, 30-min TWAP MC ≥ $1M, canonical-pool liquidity (2 × quote reserve) ≥ $100k, ≥ 1,000 non-zero holders, top-10 holders (excluding pool, burn and program accounts) ≤ 35% of supply, and creator wallet holds ≤ 3%. Candidates are ranked by 6h change in 30-min TWAP MC. The top 3 without an open market get one, with at most 15 open at a time. AI may only write the card copy and re-order within the eligible set; it never adds a token that fails the filters.
- Metric + resolution rule: MC_t = canonical-pool price × mint supply at that slot, sampled every minute, **denominated in SOL** (relative barriers make SOL moves second-order; display USD). MC_0 = 30-min TWAP at creation, frozen in the spec. **RUN** = the 10-min TWAP is ≥ 2·MC_0 while pool liquidity is ≥ 50% of creation liquidity. **RUG** = the 10-min TWAP is ≤ 0.5·MC_0, OR canonical-pool quote liquidity stays < 30% of creation liquidity for 5 consecutive minutes (the literal rug). Barriers are evaluated each minute; the first hit wins. If neither barrier is hit by expiry, the final 30-min TWAP decides: ≥ MC_0 → RUN, < MC_0 → RUG. MC_0 is the log-midpoint of the barriers, so this is just "whichever barrier it's closer to". YES = RUN.
- Window / duration: 24h standard. Fast variant: 6h with ±ln(1.5) barriers (1.5× / 0.667×).
- Line / opening price: Barriers are fixed multipliers. The model sets the opening P(RUN) by Monte Carlo: block-bootstrap 1-min log-returns from the last 14 days of comparable candidates (same MC bucket and age bucket, same filters), and run the **exact resolver logic** (TWAP barriers, liquidity rule, midpoint fallback) on each simulated path. The pricer reuses the resolver, so the two cannot disagree. Shrink the result toward the realized RUN rate of past markets and clamp to [0.10, 0.90]. Sanity anchor: for a pure price martingale, P(2× before 0.5×) = (1 − 0.5)/(2 − 0.5) = 1/3. Expect openings of 0.25-0.40 because runners drift down. L0 is sized from the open-interest cap.
- Manipulation vectors + estimated cost to manipulate: Example token at $1M MC with $100k liquidity (~$50k quote side, constant product). **Pump to 2×**: needs at least +41% of quote reserve ≈ $21k of net buys, and holding a 10-min TWAP while holders take profit into you realistically means $40-80k deployed and $5-20k expected loss. **Dump to 0.5×**: about $15k of sells (−29% of the quote reserve), which is nearly **free for anyone already holding ~$20k of the token who wanted out anyway**. The cheap direction is the dump. Cap open interest at min($2k, 2% of pool liquidity) and add a per-wallet position cap. LP pull is impossible on pump.fun migration pools (LP burned), so only the canonical pool counts.
- Insider risk: High on the RUG side (dev, bundlers, snipers, KOLs sitting on supply). The concentration and creator filters reduce it but don't remove it. Moral hazard is explicit: a market that pays on a dump rewards dumpers, so caps are non-negotiable and the pitch should say "manipulation-capped". Upside insiders (coordinated pumps) face the expensive direction.
- Data needed + likely source: Canonical PumpSwap pool reserves per minute (own indexer from swaps via PumpPortal trade stream or Helius webhooks/RPC; Birdeye/Solana Tracker OHLCV only for cross-check), mint supply (RPC), holder distribution and top-10 (Helius DAS `getTokenAccounts`), creator wallet (create tx via PumpPortal), SOL/USD for display only (Pyth). Evidence log: the slot of every barrier check plus the swap signatures that set those prices.
- Demo appeal (1-5): 5. It's the product's namesake. The live "RUN 34% / RUG 66%" card with a sustained-timer progress bar is the screenshot. "Hedge your bag: buy RUG" is a real use case even for people who never bet.
- Build effort (S / M / L): M. Needs the per-token MC/TWAP engine, a barrier evaluator and the Monte Carlo pricer. Ideas #2, #4, #5 and #6 then reuse the engine.
- Verdict: BUILD

#### 2. Vamp Flip
- Question shown to users: "Will a copycat $TICKER flip the OG $TICKER's market cap in the next 24h?"
- Family: B2 (improved)
- Universe: **OG** = a mint that passes idea #1's candidate filters, has 30-min TWAP MC ≥ $2M, and has ≥ 3 same-ticker copies launched after it (a vamp swarm). The trigger is fully deterministic. **Contenders** = every mint from the frozen launchpad program IDs whose normalized symbol equals the OG's, created after the OG and before window end, excluding the OG. Normalization: NFKC, uppercase, strip leading `$`, drop non-[A-Z0-9], apply a versioned confusables table (e.g. Cyrillic А to Latin A); the version is pinned in the spec. The universe rule is frozen at creation and **includes future vamps**, which is the whole game. Fixed-pair fallback variant: OG vs the top vamp by MC at creation.
- Metric + resolution rule: On a 5-min grid, compute the 30-min TWAP MC for the OG and each contender. A contender "flips" when its TWAP is ≥ the OG's TWAP **continuously for 30 minutes** (7 consecutive grid points) AND its canonical-pool liquidity is ≥ max($50k, 25% of OG liquidity) AND it has ≥ 500 holders at each of those points. YES if any contender flips before expiry, otherwise NO. Ratio-based, so no SOL/USD dependency.
- Window / duration: 24h. Fast variant: 6h.
- Line / opening price: No line (flip = ratio crosses 1). P_open = 1 − (1 − P_existing)·exp(−λ·T). P_existing comes from the reflection principle on the log ratio of the current top contender: 2·Φ(ln(R_0)/(σ_R·√T)), where R_0 = MC_top/MC_OG < 1 and σ_R is the realized vol of the ratio. λ = empirical rate at which new same-ticker launches reach OG size, calibrated on past swarms. Expect 2-15% openings; clamp to [0.02, 0.60]. Long-shot pricing is a feature: "20× if the vamp flips."
- Manipulation vectors + estimated cost to manipulate: (a) A vamp dev self-pumps a contender to OG size. For a $2-3M OG that means taking a fresh pool (~$15k quote) to ~30-40× price: roughly $70-120k of buys held for 30 min. Expected loss is mostly fees plus whoever sells into you, so maybe $5-15k, though the capital at risk is large. (b) OG whales dump the OG to let a vamp catch up. That only works when the OG is already near the vamp, so the 30-min sustain matters. (c) Spamming many vamps does nothing, because only the max contender matters. Cap open interest at about $2-3k per market.
- Insider risk: Medium-high. Vamp devs know when they'll launch and push; OG whales can dump. The 30-min sustain plus the liquidity and holder floors push the cost into five figures.
- Data needed + likely source: All token creates with name/symbol/creator (PumpPortal create stream; on-chain Metaplex metadata as the source of truth for symbol), a symbol index (Postgres), and pool reserves for contenders that migrate (same engine as #1; contenders still on the bonding curve can't reach a $2M OG and are skipped). Helius for evidence signatures.
- Demo appeal (1-5): 5. "The vamp flipped the OG" is peak trench content, and it shows auto-generation at its best: the system notices the swarm itself.
- Build effort (S / M / L): M (symbol index is trivial; MC tracking for N contenders reuses #1).
- Verdict: BUILD

#### 3. Trench Pulse (bond count, daily ladder + hourly pulse)
- Question shown to users: "Trenches alive today? Over/under 640 pump.fun bonds (UTC day)." / "Next hour: over 27 bonds?"
- Family: A
- Universe: Migration (graduation) events emitted by the frozen pump.fun bonding-curve program ID into the frozen PumpSwap program ID, with block time in [start, end). Optional second template: "runners", meaning tokens created inside the window that hold ≥ $1M 30-min TWAP MC with ≥ $75k liquidity (needs the #1 engine).
- Metric + resolution rule: count = number of distinct mints with a migration instruction in the window, from the canonical migration tx signatures. For each ladder line L_i, YES if count > L_i. Line values are integers, so ties are impossible. The evidence is the full list of mints plus signatures.
- Window / duration: Daily 00:00-24:00 UTC is the flagship. Hourly pulse markets are created 10 min before the hour and trade until 5 min before the end.
- Line / opening price: Negative binomial. Mean = same-hour-of-week baseline over the last 7 days × a regime factor (actual/expected over the last 6h, shrunk toward 1). Dispersion is fitted on the last 14 days. Daily ladder at P25/P50/P75 of that distribution, with opening price = exact P(count > L) (≈ 0.75 / 0.50 / 0.25 after discreteness). Hourly: a single line at the median.
- Manipulation vectors + estimated cost to manipulate: (a) Self-bonding a fresh token: buy the whole curve (~85 SOL), unwind into the migrated pool, net loss ≈ 15-20 SOL (≈ $2-4k) per fake bond (pump.fun parameters need verification by Agent 4). Moving the daily count by 1 sd (~60-80 bonds) costs ≈ $150-300k. (b) **Final-stretch pull-forward (cheap)**: buying out the last 5-15% of curves already near completion pulls real bonds into the window at near-zero or positive EV, because of migration pops. Tens of such tokens are usually available, so an hourly count can be moved by +10-20 for little more than temporary capital. Hourly open interest cap ≈ $500-1k. The daily window only suffers at its edges, so cap it at ≈ $10-20k. No one can suppress other people's bonds, so manipulation only pushes the count up and only the Over side needs caps.
- Insider risk: Low for traders. Launchpad teams can change incentives (the 6.7% spike), but announcements are public and the spec freezes program IDs.
- Data needed + likely source: PumpPortal WebSocket migration events (low latency), Helius webhooks/RPC for canonical signatures and the replay, Dune for the 7-14 day baseline backfill and cross-check.
- Demo appeal (1-5): 3 (4 with the hourly pulse resolving on camera)
- Build effort (S / M / L): S
- Verdict: BUILD

#### 4. Runner Duel ("Fight Night")
- Question shown to users: "$CATCOIN vs $DOGTHING: who's bigger at 20:00 UTC?"
- Family: B1 (trench version)
- Universe: Exactly two mints, fixed at creation. A deterministic pairing comes from idea #1's eligible set: the two highest-ranked tokens whose MCs are within ±50% of each other. AI may propose narratively juicier pairs (same meta, rival memes) from the same eligible set, and the pair is frozen once chosen.
- Metric + resolution rule: YES if 1h TWAP MC(A) > 1h TWAP MC(B) over the final hour before expiry; ties go to NO. Rug clause: if a side's canonical-pool liquidity stays < 30% of its creation level for 30 consecutive minutes, the other side wins. The ratio cancels denomination.
- Window / duration: Created at 14:00 UTC, expires 20:00 UTC daily (6h). Ad-hoc 2h variants too.
- Line / opening price: P = Φ(ln(MC_A/MC_B)/(σ_ratio·√T)), with σ_ratio from 1-min returns of the ratio over the last 6h (fat-tail haircut: shrink toward 0.5 by 10-20%).
- Manipulation vectors + estimated cost to manipulate: Moving one side's 1h TWAP by 20% on a $1-3M token with $100k+ liquidity costs roughly $10-20k of buys held for an hour. Dumping the opponent is cheaper for its holders. Cap open interest at about $2k.
- Insider risk: Medium (holders/devs of either side; the KOL shilling one side).
- Data needed + likely source: Same MC engine as #1.
- Demo appeal (1-5): 4
- Build effort (S / M / L): S (a new spec on #1's engine, no new code)
- Verdict: MAYBE (near-free stretch once #1 lands)

#### 5. Meta War (narrative baskets, median-based)
- Question shown to users: "Cat meta vs dog meta: which basket has the better day?"
- Family: C (improved)
- Universe: At creation, AI proposes two metas plus candidate members from an eligible set: age < 7d, MC ≥ $500k, liquidity ≥ $75k, ≥ 500 holders. A deterministic step freezes the top 5 per meta by 30-min TWAP MC. The published spec contains exactly 10 mints; AI never touches resolution.
- Metric + resolution rule: For each mint, r_i = ln(TWAP1h_end / TWAP1h_start) in SOL terms. If a mint's liquidity stays < 20% of its start level for 30 min, r_i = ln(0.01). Basket score = median(r_i) over 5 members. YES if median_A > median_B; ties go to NO.
- Window / duration: 24h (UTC day)
- Line / opening price: No line. P = Φ(Δμ/σ_Δ) with Δμ = 0 by default (opens ≈ 0.50) and σ_Δ from a bootstrap of the medians. A mild momentum tilt is allowed only if backtests support it.
- Manipulation vectors + estimated cost to manipulate: Moving a median means moving 3 of 5 tokens: about 3 × $10-20k = $30-60k on the pump side, less on the dump side for holders. Cap open interest at about $3k.
- Insider risk: Low-medium (it needs collusion across 3 tokens' holders).
- Data needed + likely source: Same MC engine; an LLM call over names/symbols/descriptions (PumpPortal create stream, metadata) at creation only.
- Demo appeal (1-5): 4 (the cleanest "AI proposes, math resolves" story)
- Build effort (S / M / L): S-M
- Verdict: MAYBE

#### 6. KOL Ape Check ("exit liquidity?")
- Question shown to users: "Tracked wallet #7 (+$1.2M 30d) just aped $X at $800k. RUNS to $1.6M or RUGS to $400k first? (6h)"
- Family: NEW
- Universe: A frozen, hash-published list of ~100-200 public KOL/smart-money wallet addresses (labels sourced from kolscan/GMGN, kept off-chain and treated as cosmetic). Trigger: a listed wallet buys ≥ 5 SOL of a token with MC ≥ $300k and liquidity ≥ $50k.
- Metric + resolution rule: The same first-passage spec as #1, with MC_0 = MC implied by the KOL's own swap (price at that tx's slot, deterministic). Barriers 2× / 0.5× on 10-min TWAP, liquidity rug clause, midpoint fallback at expiry.
- Window / duration: 6h
- Line / opening price: Same Monte Carlo as #1, plus an empirical "post-KOL-buy" prior per wallet cluster (how followers historically fared after that wallet's buys).
- Manipulation vectors + estimated cost to manipulate: The KOL can deliberately trigger a market (5 SOL buy), dump into followers and hold RUG. The cost is just their slippage, so this is cheap. Followers' FOMO also creates the pump. Cap open interest at about $500-1k.
- Insider risk: Very high. The KOL decides when to sell and knows whether the call is paid or bundled.
- Data needed + likely source: Helius address-activity webhooks on the frozen wallet list (cheap at about 200 addresses), the MC engine, and kolscan/GMGN for labels.
- Demo appeal (1-5): 5 (KOL drama is the most viral content in the trenches, and pump.fun's Callout Rewards now pay callers by follower outcome, so a market pricing "will followers profit?" is perfectly timed)
- Build effort (S / M / L): M
- Verdict: MAYBE as a demo scenario with anonymized wallets and tiny caps. The full version is ROADMAP as opt-in "Call markets" where a KOL posts a call and seeds YES as skin in the game (see #8). Do not name real people in market titles: that is defamation and harassment risk.

#### 7. Launchpad War
- Question shown to users: "pump.fun vs the field: does pump.fun take > 72% of Solana launchpad bonds today?"
- Family: A (variant)
- Universe: Migration events from a frozen set of launchpad program IDs, with pump.fun as the numerator and all listed launchpads (LetsBonk/LaunchLab, Meteora-DBC-based pads, Moonshot, others; the December 2026 set needs verifying) as the denominator.
- Metric + resolution rule: share = bonds_pump / bonds_all over the UTC day. YES if share > line.
- Window / duration: 24h
- Line / opening price: Beta-binomial on the share. Baseline = trailing 7-day share with a regime factor; line at the median, optional P25/P75 ladder.
- Manipulation vectors + estimated cost to manipulate: Fake or pulled-forward bonds on the smaller launchpad move the share cheaply. With a ~50 bonds/day competitor, +10 fake bonds at ≈ $2-4k each moves the share several points, ≈ $20-40k. Cap open interest at about $5k.
- Insider risk: Medium. Launchpad teams run bond-incentive campaigns and are the tribal combatants themselves.
- Data needed + likely source: Program-level Helius webhooks per launchpad (each has its own migration format) and Dune for baselines.
- Demo appeal (1-5): 3 (a 5 the week a real launchpad war is trending on X, a 2 when pump.fun simply dominates)
- Build effort (S / M / L): M (multi-launchpad indexing is the cost)
- Verdict: ROADMAP

#### 8. Commitment Bond ("put your bag where your mouth is")
- Question shown to users: "Dev of $X staked 20 SOL that it holds ≥ $300k for 24h. Does it hold?"
- Family: E (replacement) / NEW
- Universe: One mint, opted in by its creator wallet (from the create tx) or by a KOL wallet that seeds the YES side at creation.
- Metric + resolution rule: YES if the 30-min TWAP MC stays ≥ K and canonical-pool liquidity stays ≥ L at every hourly check through expiry (sustained floor). K is set by the model, not by the dev.
- Window / duration: 24h-72h
- Line / opening price: K at the model's P50 survival level for that MC bucket. The opening price comes from the model, and the dev's stake is extra YES depth.
- Manipulation vectors + estimated cost to manipulate: The dev rugs and buys NO through fresh wallets. Key mechanism: **total NO open interest is capped at ≤ 50% of the dev's YES stake**, so rugging can never pay the insider more than they lose. That needs an asymmetric cap the pm-AMM probably doesn't support out of the box.
- Insider risk: Insider by design. The asymmetric cap is what turns that risk into a public trust signal.
- Data needed + likely source: Creator wallet (PumpPortal create event), on-chain stake, MC engine.
- Demo appeal (1-5): 4
- Build effort (S / M / L): M-L (custom caps in or around the pm-AMM program)
- Verdict: ROADMAP

### My top 3 for the hackathon
1. **Rug or Run (#1).** It's the namesake: a product called Rug or Run without a rug-or-run market feels off to any trencher. It also gives the pitch line "**every runner gets a market**", which is pump.fun's own logic applied to prediction markets: many small, automatic, short-lived markets. The market price doubles as a public crowd-sourced "rug probability" that anyone can screenshot, and holders can hedge their bag by buying RUG. It shows all three pillars on one screen: auto-generated (hourly ranking rule), model-priced (Monte Carlo that reuses the resolver) and math-resolved (barrier hits with slots and signatures). Its per-token MC/TWAP engine also powers #2, #4, #5 and #6.
2. **Vamp Flip (#2).** This is the most culturally specific market (no other venue has it). It shows auto-generation at its most impressive, because the system detects the vamp swarm and opens the market by itself, and it gives long-shot pricing that degens love to share. It costs little on top of #1 (a symbol index plus the same engine). If no good vamp swarm happens during demo week, fall back to Runner Duel (#4), which is a spec-only change on the same engine.
3. **Trench Pulse (#3).** Build it **first** (day 2). It's the S-effort end-to-end pipeline proof (indexer → pricing → pm-AMM → resolver → evidence). It's the judges' "near-unmanipulable" flagship, the daily-habit market, and the hourly pulse resolves live on camera. Keep hourly caps tiny because of the final-stretch pull-forward attack.
   - Shared rule for all three: AI shows up at creation (card copy, vamp/meta pairing proposals, Meta War #5 as a stretch spec). Retention for "come back every day" on devnet needs three S-sized extras: a test-USDC faucet on wallet connect, a weekly PnL leaderboard with streaks, and X share cards with the cashtag and live odds. Without them, "real user potential" isn't visible in the demo.

### Red flags in the brief
- **PumpMarket overlap is understated.** PumpMarket is already on mainnet with ~1h graduation markets and has announced MC-milestone, price-decline and volume markets ([Crypto Briefing](https://cryptobriefing.com/crypto-prediction-market-launch), [Cointelegraph](https://cointelegraph.com/press-releases/pumpmarket-brings-prediction-markets-to-pump-fun-build-in-public-hackathon)). Any "will X bond" or "will X hit $1M" market is me-too. Differentiate on formats they don't have (first-passage rug-or-run, vamp flips, duels), on AMM pricing versus parimutuel, and on sustained, evidence-backed resolution.
- **Pump.fun is training its users on fast-cycle predictions.** Predict (Polymarket) includes 5-min BTC up/down markets, and Callout Rewards were extended to prediction positions ([crypto.news](https://crypto.news/pump-fun-polymarket-prediction-markets-mobile-app/), [Coin Alert News](https://coinalertnews.com/news/2026/11/17/pump-fun-polymarket-prediction-markets)). The appetite is real, but it is measured in minutes and hours. The brief's 48h, weekly and monthly windows are too slow. Default to 1h / 6h / 24h; the pm-AMM is designed for short-dated markets, so lean into it.
- **"Manipulation-resistant by design" overclaims.** Say "manipulation-capped". The brief mostly reasons about whales pumping, but in the trenches **dumping is the cheap direction**: holders who wanted out anyway can do it for free. Size every cap off the cheaper direction.
- **Moral hazard of rug-paying markets.** A market that pays when a token dumps rewards insiders for dumping. Judges will ask, especially given the product name. Have the answer ready: open-interest caps tied to pool liquidity, concentration and creator filters, per-wallet caps, and LP-burned canonical pools only.
- **Bond counts are cheaper to inflate than they look.** Final-stretch pull-forward (buying out nearly complete curves) is near-zero cost. Hourly bond markets must be tiny, and daily is the flagship.
- **Holder minimums are weak protection.** Sybil holders cost cents each in fees plus rent. Don't present minHolders as a safeguard. Liquidity floors, top-10 concentration and sustained TWAPs do the real work.
- **USD-denominated MC adds an oracle dependency and a hidden SOL bet.** Resolve ratio markets (duels, flips) in pure ratios, and relative-barrier markets in SOL terms. Display USD. Note the edge case where a token "halved on Dexscreener" in USD but not in SOL terms, and explain it in the rules text.
- **Devnet test money kills "come back every day".** Without a points/PnL leaderboard, streaks, a faucet and share cards, the demo can't show retention or "real user potential".
- **The 3-min video needs a resolution on camera.** 24-48h markets can't resolve live. Plan hourly markets plus a "replay" mode that runs the resolver over yesterday's slots and shows the evidence log.
- **Scope.** A + B + C + D is four families for one dev in 6 days. It's only feasible if the merged plan converges on **two engines**: an event counter (A) and a per-token MC/TWAP engine (B1, B2, C, D/#1). Everything else must be "new spec, not new code". Index MC only for migrated tokens and candidates (~660/day), never all ~37,500 daily launches.
- **Naming real KOLs or devs in market titles** is defamation and harassment risk on top of the insider problem. Use addresses or anonymized labels, or opt-in only.
- **The Telegram bot shouldn't be "optional".** Trenchers live in TG (alpha groups, trading bots). A one-way "new market: $X, rug or run? model says 34% RUN" broadcaster with deep links is the cheapest growth loop at S effort. Cut any interactive bot features instead.
- **Launchpad landscape in Dec 2026 is unverified.** The brief names pump.fun/PumpSwap "and other launchpads". Whether LetsBonk or any other pad is still a meaningful share decides whether Launchpad War (#7) is a tribal hit or a dud ([Cointelegraph on LetsBonk overtaking pump.fun](https://cointelegraph.com/news/letsbonk-overtakes-pumpfun-solana-memecoins); date unclear). Agent 4 should confirm the current set and the pump.fun curve and migration parameters behind my ~15-20 SOL per-fake-bond estimate.
