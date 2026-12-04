## Agent: On-chain data engineer (Agent 4): feasibility, metric definitions, sources

> **Bottom line.** Everything we need in v1 can be decoded from two programs: the pump bonding curve (`6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P`) and PumpSwap (`pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA`). The pinned public IDLs and about $49/month of Helius cover it. One engine does the core work: canonical venue only, post-event reserves, nominal supply, a SOL/USD rate frozen at creation, and 1-minute time-weighted bars. That engine resolves families A, B1, B2 and D with no new code per market. Three brief assumptions are wrong or underspecified: what "MC" means, whether holder counts can be reproduced, and how hard A is to manipulate.
>
> **Legend.** `[S#]` = I checked this on 2026-12-02 against the source with that number in the Appendix source table. `(inf)` = my inference or arithmetic, not verified. `(unv)` = I tried to verify, but the doc was silent or would not load. All SOL→USD numbers are illustrative at **$150/SOL**.

### Critique of existing families

- A: **Best family on data grounds, but not "near-unmanipulable".**
  - **Strong:**
    - Graduation is one on-chain event: pump `CompleteEvent {user, mint, bonding_curve, timestamp, quote_mint}` [S8].
    - Graduations are low-volume (about 660/day per the brief).
    - PumpPortal's `subscribeMigration` and `subscribeNewToken` feeds are free [S2].
    - Each event can be verified with one `getTransaction` call (1 credit) [S10].
    - Any token above about 411 SOL FDV must already have graduated, because that is where the SOL curve completes (arithmetic in Appendix A8). So a "$X MC" universe only needs the canonical PumpSwap pools of graduated coins: about 660 new pools a day, not 37,500 curves.
  - **What breaks:**
    1. **"Graduate" must be pinned to `CompleteEvent`** (curve completed), not to migration. Migration is a separate, permissionless `migrate_v2` instruction that emits `CompletePumpAmmMigrationEvent` and can lag the completion [S5][S7][S8].
    2. **The universe is no longer homogeneous**, so the spec must say which of these count:
       - SOL curves.
       - USDC curves (since 2026-05-21; secondary sources only [S29]).
       - Coins quoted in another pump coin, up to depth 2 (since Oct 13) [S4].
       - Mayhem-mode coins, which have a 2B supply and a protocol AI agent trading them for 24h [S31].
       - Holder-rewards coins [S4].
    3. **Manipulation is cheap at the margin.** BOOST (launched Jul 21, 2026) spends about 17.6 SOL in the first 5 minutes after migration buying the coin and burning what it buys [S28][S30]. Pushing a curve that sits at ≥90% progress over the line costs about 25 SOL in, and most of it comes back when you sell into the new pool. The net cost is roughly 0–3 SOL, and possibly negative once the BOOST buys land (inf; math in A8). So the attacker's limit is the number of near-complete curves available, not capital. That inventory is measurable live, and the OI cap should come from it.
    4. **Never use launches, or graduation rate (graduations/launches), as a metric.** A launch costs about 0.02–0.03 SOL in rent and fees (inf), so the count, and the rate's denominator, can be spammed.
    5. **The "$1M for 1h" variant is good, but its base count is probably single digits per 48h** (inf; measure on Day 1). One fake then moves the outcome by more than 1σ. Pick thresholds where the expected count is at least about 15.
  - **Cut** anything built on launch counts. **Keep** the graduation-count ladder (1h/4h/24h) and the sustained-MC count.
- B1: **Feasibility depends entirely on where the tokens trade.**
  - **The brief's example (WIF vs POPCAT) is the hardest case.** Neither is a pump token. Both trade across several AMM and concentrated-liquidity pools (Raydium, Orca, Meteora; inf). That means 3–4 extra decoders, a pool-selection rule, and a supply source. Effort: **L**.
  - **"Higher MC" between coins of very different size is a foregone conclusion.** The metric must be normalized: compare the log-change of TWAP MC from a baseline frozen at creation. With nominal supply, supply cancels, so a duel is a price-ratio return.
  - **Feasible in 6 days: pump-native duels.** Both coins graduated, both on canonical PumpSwap pools, using the same decoder as A.
  - **A whale's cost is roughly linear in pool depth.** In a constant-product pool (CPMM), lifting a 60-minute TWAP by x% means holding about Q·x/2 of extra quote for the whole window, where Q is quote reserves (inf). Gate both pools at Q ≥ 300 SOL-equivalent at creation.
- B2: **Resolution is just B1 with a ratio threshold on a frozen pair.**
  - **Vamp detection happens only at creation**, so it does not need to be deterministic: AI may propose and the spec freezes the mints. That removes the brief's biggest worry, "detecting pairs", from the resolver.
  - **Detection inputs:** `CreateEvent {name, symbol, uri, creator, timestamp, quote_mint, is_mayhem_mode}` [S8]. It arrives free via PumpPortal's `subscribeNewToken` [S1][S2], though PumpPortal does not document its message schema [S1].
  - **Symbol normalization:** NFKC + Unicode confusable skeleton + strip `$` and non-alphanumerics.
  - **Image matching needs the `uri` JSON**, usually on IPFS, which is slow and flaky (inf). Treat it as optional.
  - **What breaks:**
    - A hot ticker spawns many vamps (inf), so the "lead vamp" must be chosen by a rule (A10).
    - A vamp still on its curve is capped near 411 SOL FDV. "≥50% of an original worth ≥ about $125k" therefore implies the vamp graduates.
    - The vamp dev and his bundle wallets hold much of the supply. This is the most insider-exposed family after E.
  - **Keep it, with a small cap.**
- C: **Easy on data if each basket is a frozen list of graduated pump coins** (same engine). Hard if baskets include non-pump blue chips, which need multi-DEX decoding.
  - **Basket metric:** the equal-weight mean of log returns of each member's 60-minute TWAP MC. Not the sum of MCs (the biggest member dominates), and never volume.
  - **Membership is an AI-at-creation feature** using CreateEvent name/symbol plus the metadata JSON. It is UI and AI work, not data work.
  - **Cut it for the 6-day build** unless the engine is finished early.
- D: **Feasible only if "top" is computed by a fixed formula at creation and the market then tracks one frozen mint.**
  - **Proposed "top":** the token with the highest 60-minute sustained MC (best 60-bar run of 1-minute TWAPs) among coins created in the last 24h, behind a distinct-buyers gate.
  - **Ban "top % gainer".** A coin gains 14.7× just by completing its curve, because price ratio = (1.073/0.2799)² (A8). Micro-cap % moves are curve mechanics, not signal.
  - **"Runner survival" reuses the engine.** Holders or the dev can dump, which makes NO insider-favored. Defending a multi-million-dollar pool is expensive, so YES is hard to force.
- E: **The weakest family on data grounds.**
  - **Dev identity is shaky.** The candidate is `CreateEvent.creator` (or the signer `user`), but creator can be reassigned later: `set_creator` and `admin_cto` exist in the IDL [S8].
  - **Fresh wallets break per-dev history.** There are about 223k deployers a month. Funding-graph clustering is a heuristic: CEX hot wallets fund thousands of unrelated wallets, so it cannot go in a deterministic resolver.
  - **History lookups are per wallet.** Options:
    - Helius Parsed Events wallet history: 10 credits/request, wallet-scoped, no program-wide scan [S14][S18].
    - Solana Tracker `GET /deployer/{wallet}?launchpad=pumpfun` [S24]; its free tier is 2,500 requests/month [S23].
  - **"Will dev X's next launch bond within 6h" is pure insider.** The dev picks when to launch and can self-bond for 0–15 SOL net (A8).
  - **ROADMAP.** At most, show dev history as non-resolving context on market pages.

### Market ideas (ranked)

#### 1. Graduation Pulse ladder (1h / 4h / 24h)
- Question shown to users: "How many pump.fun coins will graduate between 14:00 and 15:00 UTC? Over 27.5?" (shown as a 3-rung ladder: 25th/50th/75th percentile lines)
- Family: A
- Universe:
  - Every mint whose pump bonding curve emits `CompleteEvent` in the window.
  - Spec filters, frozen at creation:
    - `quote_mint ∈ {Pubkey::default / wSOL So111…112, USDC EPjF…Dt1v}`. Excludes pump-coin and custom quotes [S4][S5].
    - `is_mayhem_mode == false`, read from CreateEvent or BondingCurve [S8].
  - Each mint counts once.
- Metric + resolution rule:
  - `S_start` = first slot with `blockTime ≥ window.start`; `S_end` = first slot with `blockTime ≥ window.end`.
  - `G = |{mint : ∃ tx, finalized, meta.err == null, slot ∈ [S_start, S_end), inner pump CompleteEvent for mint, mint passes filters}|`.
  - Over (YES) iff `G > line`. Lines are half-integers, so there are no pushes.
  - Evidence: the sorted list `(slot, txPosition, signature, mint, quote_mint)`, plus the spec hash and the decoder/IDL commit hash.
  - Migration events do not count.
  - Optional deterministic void clause: void if the pump program's ProgramData was redeployed in the window (its deploy slot is readable on-chain; inf).
- Window / duration: 1h (for the demo: it resolves on camera), 4h, 24h. Resolve at `window.end + 2 min` (finality is about 13s, i.e. 32 slots; inf).
- Line / opening price:
  - Negative binomial. Mean = same-hour-of-week baseline from a 7-day backfill × a regime factor (actual vs expected over the last 6h). Dispersion fitted on the 7 days.
  - Ladder lines at the NB 25/50/75th percentiles; opening prices from the NB CDF.
  - 660/day means about 27.5/hour.
- Manipulation vectors + estimated cost to manipulate:
  - Only upward: nobody can un-graduate a coin.
  - Forcing one extra graduation costs about 0–3 SOL net for curves at ≥90% progress (BOOST subsidizes it), and about 10–15 SOL net for curves at about 50% (A8, inf).
  - The limit is the stock of curves at ≥80% progress when the window opens. It is measurable live: count curves with `real_token_reserves ≤ 0.2 × initial_real_token_reserves`.
  - Example: +10 graduations in a 1h window (about 1.5σ) is roughly 10–50 SOL. In a 24h window, σ is larger in absolute terms and the inventory refills, so the cost per σ is several times higher (inf).
  - Cap OI per market at ≤25% of the inventory-limited cost of a 1σ move. Use 24h markets for size and 1h markets for the demo.
  - Optional hardening, deterministic from the trade log: exclude graduations where one wallet bought ≥40% of the curve's sold supply.
- Insider risk: The main insider is pump.fun itself. BOOST moved the graduation rate about 8× [S28], and the program changed 4+ times between Sep 30 and Nov 27 [S4]. Short windows and the optional void clause limit the exposure. Individual devs barely matter.
- Data needed + likely source:
  - **Live trigger:** PumpPortal WebSocket `{"method":"subscribeMigration"}` plus `subscribeNewToken`.
    - Free [S2]; one connection only [S1].
    - "processed" commitment, typically <100 ms behind gRPC from New York [S3].
    - No history [S3]; the message schema is undocumented [S1].
  - **Source of truth:** `getTransaction` (1 credit [S10]) on each signature at finalized, decoding `CompleteEvent` from the inner self-CPI instruction with the pinned `pump.json` IDL [S8]. Self-CPI events: every instruction carries `event_authority` (inf, from the IDL).
  - **Completeness audit:** Helius Parsed Events `POST /v1/parsed-events/scan` over the pump program address costs 10 credits + 1 credit per 1,000-transaction page [S14]. Whether it accepts a program address is (unv). Fallback: Dune decoded pump tables. Decoding generally lands 15–60 s after ingestion [S26], but the API needs a paid plan or trial [S27].
  - **7-day baseline backfill:** the same scan. Cost is roughly (pump tx/day ÷ 1,000) credits per day of history (inf: a few thousand credits/day).
  - **Total:** well inside Helius Developer ($49/month, 10M credits [S9]).
- Demo appeal (1–5): 3 (4 with a live counter ticking toward the line)
- Build effort (S / M / L): S
- Verdict: BUILD

#### 2. Sustained-MC Club count ("$250k club")
- Question shown to users: "How many pump.fun coins launched after Dec 3 00:00 UTC will hold ≥$250k MC for 30 straight minutes before Dec 4 00:00 UTC? Over [line]?"
- Family: A
- Universe:
  - Mints with a pump `CreateEvent` with `blockTime ≥ createdAfter`.
  - `quote_mint ∈ {SOL, USDC}`, `is_mayhem_mode == false`.
  - Measured on the canonical venue only:
    - The bonding-curve PDA `["bonding-curve", mint]` until `complete`.
    - Then the canonical PumpSwap pool PDA `["pool", index=0, pool_authority(["pool-authority", mint]), mint, quote_mint]` [S6][S8].
    - Every other pool is ignored, including Raydium, Meteora and non-canonical PumpSwap pools.
  - Because $250k is far above the curve maximum (about 411 SOL ≈ $62k), only graduated coins can qualify.
- Metric + resolution rule (definitions in A2–A7):
  - A coin qualifies if there exist **30 consecutive 1-minute bars** with `TWAP_bar(MC_usd) ≥ 250,000`, with these rules:
    - **BOOST window excluded:** bars that start within 600 s after the coin's migration slot are not eligible.
    - **Breadth gate (from the trade log):** `distinctNetBuyers(create → end of run, minNetQuoteUsd = 15) ≥ 150`.
    - **Holder gate (snapshot):** `holders(minBalance = 10,000 tokens, onCurveOwnersOnly) ≥ 300` at the first holder snapshot after the run ends. The snapshot is published with its `last_indexed_slot`.
  - YES iff `count(qualifying mints) > line`.
  - Evidence: per qualifying mint, the run start/end slots, 30 bar values, and the event signatures inside the run.
- Window / duration: 24h (demo) or 48h. Resolve at `end + 5 min`.
- Line / opening price:
  - Poisson or NB on counts produced by running the exact same detector over the 7-day backfill. The detector itself provides the prior.
  - Set X (100k/250k/500k/1M) so the expected count is ≥15. Optionally ladder over X instead of over the count.
- Manipulation vectors + estimated cost to manipulate:
  - **Capital:** in a CPMM, lifting a freshly graduated pool from about 411 SOL FDV to $250k (≈1,667 SOL FDV) needs `ΔQ ≈ Q0(√f − 1) ≈ 80 × (√4.05 − 1) ≈ 81 SOL` (inf). At $1M it is about 240 SOL.
  - **Round-trip loss is only fees** if nobody else trades (PumpSwap: 20 bps LP + 5 bps protocol + creator fee [S6]).
  - **The real cost** is organic sell flow absorbed over 30 minutes, plus the breadth gate (150 wallets × $15, mostly recoverable) and holder sybils (about 0.002 SOL of recoverable rent each, inf).
  - **Estimate:** 10–40 SOL (≈$1.5–6k) per fake qualifier at $250k.
  - Cap OI so that faking enough qualifiers to move the count by 1σ costs ≥4× the cap.
- Insider risk: Devs and KOL groups of candidate coins can time pumps. The count format dilutes any single insider. Moderate.
- Data needed + likely source:
  - **Live:**
    - Helius `transactionSubscribe` (a Helius-extension websocket, not on the Free plan [S9]).
    - `accountInclude` = canonical pool PDAs of graduated universe coins: up to 50,000 addresses [S16], `commitment: "confirmed"`.
    - Metered at 2 credits per 0.1 MB [S10]. About 1M tx/day × 3 KB is roughly 60k credits/day (inf).
    - Decode PumpSwap `BuyEvent`/`SellEvent`: they carry `virtual_quote_reserves (i128)`, `base_supply`, `pool`, `user` [S8]. Take post-trade vault balances from `meta.postTokenBalances`.
    - Discover pools from PumpPortal `subscribeMigration` (free) or by deriving the PDA [S8].
  - **Holder snapshots:** Helius DAS `getTokenAccounts {mint, limit, cursor}` [S11], 10 credits/page [S10]. Page size ≤1,000 per the Helius blog [S19]. Run only for candidates that completed a run, so a few hundred credits/day.
  - **Resolver replay path:** `getTransactionsForAddress(pool, {transactionDetails:"full", sortOrder:"asc", filters:{slot:{gte,lt}, status:"succeeded"}})` at 10 credits per 100 transactions, with `slot:position` pagination [S12].
  - **Cross-check only:** Birdeye `GET /defi/v3/ohlcv` (free tier: 30k CU/month, 1 rps [S20][S21][S22]).
- Demo appeal (1–5): 4
- Build effort (S / M / L): M (it is *the* engine; everything below reuses it)
- Verdict: BUILD

#### 3. Vamp Chase
- Question shown to users: "Will $VAMP reach 50% of $ORIGINAL's market cap (15-minute sustained) within 48h?"
- Family: B2
- Universe: a frozen pair (O, V).
  - **O:**
    - Pump-native and graduated.
    - 60-minute TWAP FDV ≥ $300k at creation.
    - Age ≤ 72h.
  - **V:**
    - Pump `CreateEvent` with slot > O's create slot, and `V.creator ≠ O.creator`.
    - `skeleton(V.symbol) == skeleton(O.symbol)` OR `skeleton(V.name) == skeleton(O.name)` (A10).
    - Curve progress ≥30% at creation.
    - `quote_mint ∈ {SOL, USDC}`, not mayhem.
  - **Lead vamp:** the highest curve progress at creation; ties go to the earliest slot.
  - AI may propose O and rank the candidates. The spec freezes both mints.
- Metric + resolution rule:
  - Per 1-minute bar m: `r_m = TWAP_m(MC_usd(V)) / TWAP_m(MC_usd(O))`.
  - YES iff there exist 15 consecutive bars in `[T0, T0+48h)` with `r_m ≥ 0.5`, AND `distinctNetBuyers(V, T0 → run end, $15) ≥ 100`.
  - V is priced on its curve until it completes, then on its canonical pool (A2). The frozen SOL/USD rate cancels when both are SOL-quoted.
- Window / duration: 48h; a 6h variant for the demo.
- Line / opening price:
  - Barrier-crossing probability for the log-ratio. σ comes from both coins' 1-minute realized volatility and their correlation over the last 6h. While V is still on its curve, multiply by P(V completes), taken from an empirical hazard by progress bucket (backfill).
  - Floor/ceiling the opening price at [3%, 97%].
- Manipulation vectors + estimated cost to manipulate:
  - **YES side:** the V dev or bundle wallets pump V. If O = $1M, V needs $500k: finish the curve (≤85 SOL in) and then about 150 SOL more into the pool, held 15 minutes (inf). Net loss is roughly 20–60 SOL, because they exit into their own pump.
  - **NO side:** O's whales lift O, which costs more because O's pool is deeper.
  - Cap OI ≤ $1–2k (devnet notional) and label the market "insider-heavy".
- Insider risk: High. V's dev knows when he will push, and bundles concentrate supply. Mitigation: require V's top-10 buyer share ≤50% of curve-sold tokens at creation (from the trade log).
- Data needed + likely source:
  - **Detection:** PumpPortal `subscribeNewToken` (free [S2]) for `name/symbol/uri/creator`. The fields are documented in the IDL's `CreateEvent` [S8]; PumpPortal's own schema is (unv).
  - **V on its curve:** pump `TradeEvent`, which includes `virtual_quote_reserves/virtual_token_reserves/real_*` [S8], via Helius `transactionSubscribe` on V's bonding-curve PDA. Alternative: PumpPortal `subscribeTokenTrade` at 0.01 SOL per 10,000 trades [S2].
  - **O:** canonical pool, as in #2.
  - **Optional:** perceptual hash of the `uri` image (IPFS fetch).
- Demo appeal (1–5): 5
- Build effort (S / M / L): M (S once #2 exists, plus symbol matching)
- Verdict: BUILD (capped)

#### 4. Trench Duel (pump-native)
- Question shown to users: "$A vs $B: which gains more (1h TWAP market cap) by Sunday 20:00 UTC?"
- Family: B1
- Universe:
  - Two graduated pump coins (SOL/USDC quote, not mayhem).
  - Each canonical pool has effective quote reserves ≥300 SOL-equivalent at creation (≈$0.9M FDV, inf from A6).
  - The AI may propose similar-size or same-narrative pairs; the spec freezes the mints and the baselines.
- Metric + resolution rule:
  - `TWAP60_X(T0)` = time-weighted MC over the 60 minutes before creation, frozen in the spec.
  - YES(A) iff `ln(TWAP60_A(T)/TWAP60_A(T0)) > ln(TWAP60_B(T)/TWAP60_B(T0))`, where `TWAP60(T)` covers `[T−60m, T)`. An exact tie → NO.
  - A rug counts: the last pool state is carried forward, so a dead coin has about zero return.
- Window / duration: 24–72h.
- Line / opening price: about 50% by construction (zero-drift log-ratio). The quant model may tilt it with short-horizon momentum; σ of the ratio comes from 7 days of 1-minute bars.
- Manipulation vectors + estimated cost to manipulate:
  - Lifting one side's 60-minute TWAP by x% means holding about Q·x/2 of extra quote for 60 minutes (CPMM, inf). With Q = 300 SOL and x = 10%, that is about 15 SOL of capital plus absorbed sells. Cheap.
  - Mitigations:
    - Use a 4h end-TWAP.
    - Raise the pool gate to Q ≥ 1,000 SOL (≈$10M FDV, inf) for larger caps.
    - Cap OI at ≤25% of `Q_min × 0.05` (USD).
- Insider risk: Moderate and symmetric (whales or devs on either side).
- Data needed + likely source: same as #2 (Helius `transactionSubscribe` on 2 pools; replay via `getTransactionsForAddress` [S12]). Blue-chip duels such as WIF/POPCAT need Raydium/Orca/Meteora decoders or a price oracle; that is roadmap.
- Demo appeal (1–5): 4
- Build effort (S / M / L): S (after #2)
- Verdict: BUILD (a spec instance of the same pair-compare template as #3)

#### 5. Runner Survival
- Question shown to users: "Today's top runner $XYZ held $4.2M for an hour. Will it still be above $2.1M 24h from now?"
- Family: D
- Universe: one mint, chosen by formula at creation. Among pump coins created in `[T−24h, T)` (SOL/USDC, not mayhem, `distinctNetBuyers ≥ 300`), pick the highest `peak60` = the maximum, over all 60-bar runs, of the minimum 1-minute TWAP in the run. Then freeze the mint and `peak60`.
- Metric + resolution rule: YES iff `TWAP(MC_usd) over [T+23h, T+24h) ≥ 0.5 × peak60`.
- Window / duration: 24h.
- Line / opening price: empirical survival frequency of past daily runners (7-day backfill, so n = 7, too small), blended with lognormal `Φ(ln(MC_0/K)/(σ√T))` using realized σ. The quant model should set the blend weight.
- Manipulation vectors + estimated cost to manipulate:
  - **YES (defend):** a $4.2M FDV pool (≈28k SOL) has Q ≈ 80 × √68 ≈ 660 SOL (inf). Holding it ≥2× above where it would otherwise trade for an hour costs hundreds of SOL. Hard.
  - **NO (dump):** the dev or team selling is already likely; their information edge is the problem, not cost.
- Insider risk: High on NO (team allocations, KOL exits). Medium overall.
- Data needed + likely source:
  - Same engine as #2.
  - Selecting the runner needs `peak60` for every graduated coin from the last 24h: already in our bars if we track all graduated pools (about 660/day).
  - Otherwise replay each pool with `getTransactionsForAddress` at about 10–50 credits per coin [S12].
- Demo appeal (1–5): 4
- Build effort (S / M / L): S
- Verdict: MAYBE (BUILD if Day 5 has slack)

#### 6. Bond or Burn (single-curve graduation sprint)
- Question shown to users: "$TICKER is 62% bonded. Will it graduate in the next 60 minutes?"
- Family: NEW (per-token version of A)
- Universe: one curve, auto-selected at creation:
  - Progress `p = 1 − real_token_reserves / initial_real_token_reserves` in [50%, 75%]. Read `initial_real_token_reserves` per curve; it is 793.1M for standard SOL curves [S5].
  - Age ≤30 minutes; `distinctNetBuyers ≥ 50`; top-10 buyer share ≤50% of curve-sold tokens.
  - Not mayhem; SOL/USDC quote.
- Metric + resolution rule: YES iff a finalized, successful tx with slot < `S(T0 + 60m)` contains a pump `CompleteEvent` for the mint.
- Window / duration: 60 minutes (fast cadence; dozens per hour possible).
- Line / opening price: empirical hazard `P(complete ≤ 60m | progress bucket, age, 5-min net buy velocity)`. Kaplan–Meier over 7 days of curves, or a logistic fit. Needs trade-level backfill of all curves (the heaviest backfill of any idea; Dune is better suited than RPC).
- Manipulation vectors + estimated cost to manipulate:
  - Completing from 50% costs about 67 SOL in and about 10–15 SOL net after selling into the new pool. From 75% it costs about 37 SOL in and about 3–6 SOL net. BOOST makes both cheaper (A8, inf).
  - So YES can be bought cheaply. Cap OI ≤ $200 notional.
- Insider risk: Very high. The dev and sniper bundles decide whether the curve fills. This is betting on a whale's intent.
- Data needed + likely source: the per-curve `TradeEvent` stream (Helius `transactionSubscribe` on curve PDAs, or PumpPortal `subscribeTokenTrade` at 0.01 SOL per 10k trades [S2]). Curve state comes from `TradeEvent` reserves [S8].
- Demo appeal (1–5): 5
- Build effort (S / M / L): S
- Verdict: MAYBE (great demo cadence; ship only with a tiny cap and a "degen" label)

#### 7. Bond Survival Rate
- Question shown to users: "Of the coins that graduate today, will more than 18% be above their graduation market cap 24h later?"
- Family: A (new variant)
- Universe: all mints with a `CompleteEvent` in `[D, D+24h)` (SOL/USDC, not mayhem); N is known only at window end.
- Metric + resolution rule:
  - Per mint i: `M_grad,i` = FDV at the completing event (last curve state; A2).
  - `s_i = 1` iff the TWAP of MC over `[t_i+23h, t_i+24h)` on the canonical pool is ≥ `M_grad,i`. Both sides are measured in quote units, so no USD rate is needed.
  - `rate = Σ s_i / N`. YES iff `rate > line`. Resolves at D+48h.
- Window / duration: 48h total (24h of graduations + 24h of survival).
- Line / opening price: beta-binomial from the last 7 days of the same statistic.
- Manipulation vectors + estimated cost to manipulate:
  - Each coin is about 0.15 percentage points (1/660).
  - Lifting a coin from 0.3× to 1.0× graduation FDV needs about 36 SOL held 1h (Q ≈ 44 SOL, f = 3.3, inf).
  - Moving the rate by 1 pp needs about 7 coins ≈ 250 SOL of capital. Robust.
- Insider risk: Low (no single dev matters).
- Data needed + likely source: either a live subscription to all graduated pools, or one `getTransactionsForAddress(pool, slot range)` per coin at t+24h (10 credits per 100 tx [S12]): about 660 × 10–50 ≈ 7–33k credits/day.
- Demo appeal (1–5): 3
- Build effort (S / M / L): S–M
- Verdict: MAYBE (an excellent robust "flagship #2" if A's count markets look too thin)

#### 8. Narrative Basket Race
- Question shown to users: "Will the AI-picked CAT basket beat the DOG basket over the next 24h?"
- Family: C
- Universe: two frozen lists of 5 graduated pump coins each. The AI proposes members from CreateEvent name/symbol and the `uri` metadata JSON. Each member needs Q ≥150 SOL at creation.
- Metric + resolution rule: `R_basket = (1/5) Σ ln(TWAP60_i(T)/TWAP60_i(T0))`, with each `TWAP60_i(T0)` frozen in the spec. YES iff `R_cat > R_dog`. Dead members carry their last state forward.
- Window / duration: 24h.
- Line / opening price: about 50%; σ of the basket log-return difference from 1-minute bars.
- Manipulation vectors + estimated cost to manipulate: pump the shallowest member; equal weighting cuts the effect to 1/5. Cost is about Q_min·x/2 per member per window.
- Insider risk: Moderate (devs of individual members).
- Data needed + likely source: same engine × 10 pools, plus a metadata fetch for the AI (IPFS/Arweave; slow and flaky, inf).
- Demo appeal (1–5): 4
- Build effort (S / M / L): M (mostly AI and UI, not data)
- Verdict: ROADMAP (MAYBE if the engine is done by Day 4)

### My top 3 for the hackathon
1. **Graduation Pulse ladder (#1).** It has the smallest data surface: one event type, about 27 a hour, verified with one `getTransaction` each. It proves the whole pipeline end to end: ingest → model line → pm-AMM → deterministic resolver → evidence bundle. The 1h windows can be created *and resolved on camera* within the 3-minute video's backstory. Build it first (Day 1–2) as the determinism reference.
2. **Sustained-MC Club count (#2).** This builds *the* engine: canonical-venue price, nominal-supply MC, frozen USD rate, 1-minute TWAP bars, a sustained detector, gates, and replay. #3, #4, #5 and #7 then become JSON specs, which is the brief's "new market type = new spec, not new code" claim made real. It is also the right place to show "sustained, not wicks" visually.
3. **Vamp Chase (#3), shipped as the "pair-compare" spec, with the Trench Duel (#4) as a second instance of the same spec.** It is the wow moment and AI-at-creation in one market. The AI picks the original and the lead vamp; the resolver is pure math on a frozen pair. If symbol matching slips, ship the duel with no new code.

### Red flags in the brief
- **"MC" is undefined, and it now has five moving parts.** The spec must pin each one (proposal in A3/A4):
  - **Supply:** 1B nominal; 2B for mayhem coins [S31]; BOOST burns about 4% of supply after migration (inf from the 17.6 SOL buy [S30]).
  - **Quote asset:**
    - SOL.
    - USDC since 2026-05-21 [S29].
    - Pump coins up to depth 2 since Oct 13 [S4].
    - Custom quote pairs. A per-curve `creator_fee_bps` exists for "custom pair" coins [S5]. Reports of 93 quote pairs including tokenized stocks are (unv).
  - **USD conversion source.**
  - **Which venue.**
  - **Decimals:** tokens 6, SOL 9, USDC 6. The token's 6 decimals follow from 1e15 raw supply = 1e9 tokens [S5].
- **"A is near-unmanipulable" is too strong.** Since BOOST, pushing a ≥90% curve over the line costs about 0–3 SOL net (A8, inf). The cap must come from the measured inventory of near-complete curves, not from launch economics.
- **`minLiquidityUsd` is redundant for canonical pump pools.** The LP from `migrate` is burned [S5], and a CPMM's quote reserves are a deterministic function of price: `Q = Q0·√(FDV/FDV0)`. At $1M FDV, Q ≈ 322 SOL ≈ $48k per side, about $97k two-sided (inf). So `minLiquidityUsd: 50000` is always true there. It only bites if we aggregate non-canonical pools, which we should not, or for other launchpads. Replace it with the canonical-venue rule plus a distinct-buyer gate.
- **`"sources": ["pumpfun", "pumpswap"]` is a universe hole.** PumpSwap is a DEX, not a launchpad. `create_pool` accepts any signer as `creator` [S8], gated only by a GlobalConfig disable flag and a `whitelist_pda` whose use is (unv). So anyone may be able to create PumpSwap pools for arbitrary tokens (inf). The universe must be "mints with a pump `CreateEvent`", priced only on the canonical index-0 pool whose creator is the `pool-authority` PDA [S6][S8].
- **`minHolders` is not reproducible by "anyone re-running the script".**
  - No API returns holders-by-mint at a past slot. Helius historical state is by-owner only, needs a Business plan, is in beta, and starts Sep 7, 2026 [S13].
  - DAS `getTokenAccounts` returns *current* state with a `last_indexed_slot` [S11].
  - Holder counts are cheap to sybil: about 0.002 SOL of recoverable rent per wallet (inf).
  - Use holders only as a published snapshot gate with margin. Put the reproducible breadth requirement on log-derived distinct net buyers (A7).
- **PumpPortal can't be the source of truth.**
  - Its data is at "processed" commitment and it keeps no history [S3].
  - The message schema is undocumented [S1].
  - Since May 1, 2026, trade streams need an API key and cost 0.01 SOL per 10k trades [S2].
  - Use it as a free trigger; resolve only from finalized RPC data.
- **"Helius webhooks" are the legacy path.** Enhanced Transactions is "in maintenance mode" at 100 credits/call. Parsed Events (10 credits) and Parsed Streams (1 credit/event) succeed it [S10][S14][S15]. The Free plan lacks the Helius-extension websockets (`transactionSubscribe`) [S9]. Budget the $49 Developer plan from Day 1.
- **Pump.fun changes the program every few weeks:** Sep 30 negative virtual reserves; Oct 13 depth-2 quotes; Nov 25 fee-recipient rotation; Nov 27 block-0 tax, with BondingCurve now 206 bytes [S4]. A mid-hackathon upgrade can break decoders.
  - Pin the IDL by git commit.
  - Decode appended fields leniently (pump's own docs say missing trailing fields read as 0/false [S5][S6]).
  - Record Helius's IDL-at-slot (`GET /v1/parsed-events/idl/{programId}/{slot}` [S14]) in the evidence.
- **Graduation-rate history in the brief may be off.** The Block (Jul 29, 2026) says 6.7% was "about 8× the June average", which implies June was about 0.8%, not about 0.2% [S28]. Reconcile before using it as a prior or in the pitch.
- **The model needs 7 days of history, but our indexer starts Dec 2–3.** Backfill is a Day-1 task: Helius Parsed Events scan [S14] or Dune (the API needs a paid plan or trial [S27]; curated Solana tables run 6–7h stale [S26]). Without it, the pricing engine has no baseline until the demo is over.
- **Exclude mayhem coins and the BOOST window.** Mayhem coins have a protocol AI agent trading them for 24h [S31]; drop them via the `is_mayhem_mode` flag in CreateEvent/BondingCurve [S8]. BOOST buy-and-burn runs for 5 minutes after migration and inflates price and volume; detect it with `BoostBuyAndBurnEvent` [S8][S30].
- **Wall-clock time is ambiguous on Solana.** `blockTime` has 1-second resolution and many slots share a second. Define windows by slot boundaries (first slot with `blockTime ≥ t`) and order events by `(slot, txPosition, ixIndex)`. `getTransactionsForAddress` paginates by `slot:position` [S12].
- **Third-party aggregators are not reproducible**, so use them only for calibration and cross-checks.
  - Birdeye OHLCV has outlier filtering on by default [S22]. Its free tier is 30k CU at 1 rps [S20].
  - Solana Tracker computes MC its own way [S25]. Its free tier is 2,500 requests/month, and Datastream starts at €397/month [S23].
- **Indexing "everything" (the architecture's Indexer box) is unnecessary in 6 days.** Index all creates and completions (cheap). Track trades only for graduated universe pools and explicitly market-linked curves.

### Appendix: metric definitions and sources

**A1. Canonical event log (the only resolver input)**
- **Event row:** `{slot, txPosition, ixPath, signature, blockTime, program, eventName, decodedFields, idlCommit}`.
- **Admission rules:**
  - Successful txs only (`meta.err == null`), finalized only.
  - Events are decoded from inner self-CPI instructions with the pinned `pump.json` / `pump_amm.json` [S8].
  - Do not rely on `logsSubscribe` "Program data:" lines. Solana truncates large logs (inf), and Helius `logsSubscribe` accepts only one pubkey in `mentions` (translated doc snippet, (unv) in English) [S33].
- **Ordering:** total order by `(slot, txPosition, ixPath)`. One tx can hold several events (`multi_hop_swap`, `multi_hop_curve_swap`, bundles); process all of them in order.
- **Two data paths must agree before the outcome is posted:**
  1. The live DB, fed by `transactionSubscribe`.
  2. An RPC replay: `getTransactionsForAddress(account, full, asc, slot range, status:"succeeded")` for each canonical curve or pool [S12].
- **Evidence bundle:** spec hash, slot range, event list, IDL commit, resolver git SHA, output.

**A2. Price (quote units per token)**
- **On the curve, before `complete`:**
  - `P = (virtual_quote_reserves / 10^qd) / (virtual_token_reserves / 10^6)`, with `qd` = 9 for SOL and 6 for USDC.
  - Take the reserves from the latest `TradeEvent` (fields `virtual_quote_reserves`, `virtual_token_reserves` [S8]). That they are post-trade values is (inf); verify on one tx Day 1.
- **Completing v3 buys:** `TradeEvent` → `CompleteEvent` → `PostCompleteBuyEvent`. The last one carries `pool_base_reserves_after / pool_quote_reserves_after`, which seed the pool's opening state [S7]. Indexers that read only `TradeEvent` undercount the completing buy [S7].
- **Gap state:** from `CompleteEvent` until migration, P is frozen at the last curve state (trading fails with `BondingCurveComplete` [S7]).
- **On the canonical pool:**
  - `P = (quoteVaultAmount + virtual_quote_reserves) / baseVaultAmount`. Pump's docs say to "use `effective_quote_reserves` … wherever you quote, price, or index a pool"; `virtual_quote_reserves` is a signed i128 and can be negative [S4][S6].
  - Take vault amounts from the tx's `meta.postTokenBalances` and `virtual_quote_reserves` from the Buy/SellEvent [S8]. Both are inside the transaction, so no historical account read is needed.
- **Canonical pool address** (derivable): `pool = PDA(pump_amm, ["pool", u16 0, pool_authority, mint, quote_mint])`, `pool_authority = PDA(pump, ["pool-authority", mint])` [S6][S8]. All other pools are ignored.

**A3. Supply and MC**
- **Supply:** `MC_quote = P × S_nominal`, where `S_nominal = CreateEvent.token_total_supply` [S8]. That is 1e9 tokens for standard coins [S5] and 2e9 for mayhem coins [S31], which are excluded anyway.
- **Nominal FDV, not burn-adjusted.** It matches what trench UIs show, and the ≈4% BOOST burn is a known, uniform bias.
- **Optional burn-adjusted variant:** use `BuyEvent/SellEvent.base_supply` [S8]. Its semantics are (inf); verify first.

**A4. USD conversion (frozen at creation)**
- **Rule:** `MC_usd = MC_quote × R_q`, with `R_USDC = 1` and `R_SOL` = a SOL/USD rate recorded in the spec at creation (source, timestamp and value published).
- **Why frozen:**
  - The resolver needs no oracle at expiry.
  - Pyth historical prices now need an API key [S32], and its Benchmarks route is reportedly being deprecated (forum, (unv)).
  - The rate cancels in duels, vamp ratios and survival rates.
- **Trade-off:** a 10% SOL move shifts a "$1M" threshold by 10% in real terms. That is acceptable for markets of 48h or less, and the UI shows the frozen rate.
- **Excluded in v1:** pump-coin-quoted and custom-quote coins. Later they can be converted through the quote coin's own canonical venue at the same slot.

**A5. TWAP and "sustained"**
- **Step function:** `MC(t)` = MC after the last admitted event with `blockTime ≤ t`. Within one second, the last event by `(slot, txPosition, ixPath)` holds for the remainder.
- **Bar:** `TWAP_bar(m) = (1/60) ∫_{t_m}^{t_m+60} MC(t) dt` over aligned UTC minutes. The bar opens with the carried-forward value; a bar with no events = carried value.
- **Spec form:** `"sustained": {"barSec": 60, "bars": N, "op": ">=", "value": X}`. It holds iff there exist N consecutive bars with `TWAP_bar ≥ X`.
- **Effect:** a one-second wick moves a bar by only 1/60 of its size; holding the level for N minutes is required.
- **BOOST exclusion:** `"excludeAfterMigrationSec": 600` drops bars starting within 600 s after the migration slot.
- **Longer windows:** `TWAP_W(T)` = mean of `TWAP_bar` over the bars in `[T−W, T)`.

**A6. Liquidity**
- **Canonical pool:** `L_usd = 2 × Q_eff × R_q`, with `Q_eff` = effective quote reserves (A2).
- **On the curve:** report `real_quote_reserves × R_q` as "curve depth"; do not gate on it.
- **Constant-product facts used throughout (inf):**
  - `Q = Q0·√(FDV/FDV0)`.
  - Lifting FDV by a factor f costs `ΔQ = Q·(√f − 1)`.
  - Holding a TWAP x% higher for a window needs about `Q·x/2` of extra quote held for that window.
  - Q0 ≈ 70–85 SOL at a fresh pool. The exact opening reserves under BOOST are (unv); read them from the first `CreatePoolEvent` / `PostCompleteBuyEvent` [S8].
- **Why the brief's liquidity gate is redundant:** at $1M FDV, Q ≈ 322 SOL ≈ $97k two-sided, so `minLiquidityUsd: 50000` is always satisfied (Red flags).

**A7. Breadth: distinct net buyers (reproducible) and holders (snapshot)**
- **Distinct net buyers:**
  - `distinctNetBuyers(mint, t0, t1, q)` = `|{user : Σ buys_quote_usd − Σ sells_quote_usd ≥ q}|`.
  - Inputs: pump `TradeEvent` (`user, is_buy, quote_amount/sol_amount`) and PumpSwap `BuyEvent.quote_amount_in` / `SellEvent.quote_amount_out` [S8], on the canonical venue in `[t0, t1)`.
  - Exclude `CreateEvent.creator`.
  - Fully deterministic, and free once the trade log exists.
  - Sybil cost is about q plus fees per wallet (mostly recoverable). It is a spam filter, not a security control.
  - Router or terminal trades: `user` should be the end wallet for Jupiter and bot terminals (inf).
- **Holders:**
  - `holders(mint, minBalance, slot*)` = the number of distinct owners where:
    - the summed balance of the mint across all of the owner's token accounts is ≥ minBalance (default 10,000 tokens, i.e. 0.001% of 1e9);
    - the owner is on the ed25519 curve. This excludes every PDA: bonding curve, pool, pool-authority, BOOST vault (inf);
    - the owner is not the incinerator `1nc1nerator11111111111111111111111111111111`.
  - `slot*` = the `last_indexed_slot` returned by DAS [S11].
  - Note: new `create_v2` coins are **Token-2022** (`token_program = TokenzQdB…` in `create_v2` [S8]). Any `getProgramAccounts` fallback must query Token-2022 and cannot rely on a fixed `dataSize` (inf).
  - Source: Helius DAS `getTokenAccounts {mint, limit ≤1000, cursor}` at 10 credits/page [S10][S11][S19]. A 5k-holder coin is about 50 credits per snapshot.
  - Publish the full owner→balance list. Only run snapshots for candidates.

**A8. Bonding/graduation events and curve math**
- **Events and fields** [S8]:
  - `CreateEvent`: name, symbol, uri, mint, bonding_curve, user, creator, timestamp, reserves, token_total_supply, token_program, is_mayhem_mode, quote_mint, depth, …
  - `CompleteEvent`: user, mint, bonding_curve, timestamp, quote_mint.
  - `CompletePumpAmmMigrationEvent`: …, pool, quote_mint.
  - PumpSwap `CreatePoolEvent`, `BoostBuyAndBurnEvent`.
- **Definitions:**
  - **graduated** := a `CompleteEvent` exists.
  - **migrated** := a `CompletePumpAmmMigrationEvent` exists (operator- or permissionless-driven; can lag [S5][S7]).
  - `BondingCurve.complete` is set at the end of the buy that empties `real_token_reserves` [S5].
- **SOL curve parameters** (Global: initial virtual tokens 1.073e9, virtual SOL 30, real tokens 793.1M, supply 1e9 [S5]):
  - `k = 32.19e9`.
  - At completion: `vT = 279.9M`, `vQ ≈ 115.0 SOL`, raised ≈ 85.0 SOL.
  - End price ≈ 4.109e-7 SOL/token, so **end FDV ≈ 411 SOL** (start 27.96 SOL). The ratio is (1.073/0.2799)² = **14.70×**.
  - USDC curve: $4,000 start → $58,783 end, which matches the 14.70× ratio exactly [S29].
  - Curves now store their own `initial_virtual_quote_reserves` [S8], so read them per curve.
- **Cost to force a graduation** (inf; pool after migration taken as about 80 SOL / 195M tokens, roughly continuous with the curve end per [S7]):

  | Curve progress at start | SOL in to complete | Tokens received | Sold back into new pool | Net loss before BOOST |
  |---|---|---|---|---|
  | 90% | ≈ 25.4 SOL | 79.3M | ≈ 23.2 SOL | ≈ 2–3 SOL |
  | 50% | ≈ 67.4 SOL | 396.6M | ≈ 53.6 SOL | ≈ 14 SOL |

  The 17.6 SOL BOOST buy-and-burn in the next 5 minutes [S30] can pay back much of that loss.
- **Progress** := `1 − real_token_reserves / initial_real_token_reserves`.

**A9. Dev wallet history**
- **Dev** := `CreateEvent.creator` frozen at creation. Also record `user` (the signer); they can differ, and `set_creator` / `admin_cto` can change the creator later [S8].
- **Forward history:** our own CreateEvent log (PumpPortal `subscribeNewToken`, free [S2]).
- **Backfill per wallet:**
  - Helius Parsed Events transaction-history, filtered to `create`/`create_v2`: 10 credits/request, wallet-scoped only, no server-side instruction filter, check `transactionStatus` [S14][S18].
  - Or Solana Tracker `GET /deployer/{wallet}?launchpad=pumpfun` [S24].
- **Per-launch stats:**
  - Graduated? (CompleteEvent).
  - `peak60` (A5), via pool replay at about 10–50 credits per coin [S12].
- **Not resolver-grade:** wallet clustering by funding source. It stays a UI signal only.

**A10. Vamp detection (creation-time only)**
- `skeleton(s)` = Unicode TR39 confusable skeleton of NFKC(s), uppercased, leading `$` stripped, keeping only `[A-Z0-9]`.
- **Candidate if all hold:**
  - `skeleton(V.symbol) == skeleton(O.symbol)`, OR `skeleton(V.name) == skeleton(O.name)`, OR (optional) image dHash Hamming distance ≤6 on the `uri` JSON image.
  - V created after O; `V.creator ≠ O.creator`; V not mayhem.
- **Lead vamp:** the highest progress at creation (≥30%); ties go to the earliest slot.
- The AI may override the ranking. Whatever it proposes is frozen.

**A11. Source matrix (role, latency, cost)**

| Source | Use in v1 | Latency | Cost | Resolver-grade? |
|---|---|---|---|---|
| PumpPortal WS `subscribeNewToken` / `subscribeMigration` [S1][S2][S3] | Discovery triggers | "processed", <100 ms behind gRPC (NY) | Free; one connection; ≤200 subscribe msgs/s; ≤5,000 keys per message; bans expire hourly | No (processed, no history, schema undocumented) |
| PumpPortal `subscribeTokenTrade` / `subscribeAccountTrade` [S2] | Optional curve trade feed | same | 0.01 SOL / 10k trades; API key + ≥0.02 SOL wallet | No |
| Helius `transactionSubscribe` [S9][S10][S16] | Trades on tracked curves and pools | confirmed (inf: about 1 s) | 2 credits / 0.1 MB; Developer+ | Live cache; finalized replay decides |
| Helius `getTransaction` / `getTransactionsForAddress` [S10][S12] | Verification and replay | on demand | 1 credit; 10 credits / 100 full tx | **Yes** |
| Helius DAS `getTokenAccounts` [S10][S11] | Holder snapshots | current state + `last_indexed_slot` | 10 credits / page; DAS 2 rps Free, 10 rps Developer [S9] | Snapshot only |
| Helius Parsed Events (+ `/scan`) [S14] | Backfill, completeness audit, IDL-at-slot | on demand | 10 credits / request; scan +1 credit per 1,000-tx page | Audit |
| Helius historical account state [S13] | Optional third-party audit of curve/pool state at a slot | on demand | 0 credits in beta; Business+; from Sep 7, 2026 | Audit |
| Birdeye `/defi/v3/ohlcv` [S20][S21][S22] | Cross-check, σ calibration | aggregator (unv) | Free 30k CU/month, 1 rps; 25–100 CU per call | No (outlier filter on by default) |
| Solana Tracker [S23][S24][S25] | Optional discovery and holders | (unv) | Free 2,500 requests/month; Datastream ≥ €397/month | No |
| Dune [S26][S27] | 7-day baseline backfill | decoded 15–60 s; curated Solana 6–7 h | UI free (view); API paid or trial | Audit / backfill |

**A12. Minimal 6-day data plan and budget**
- **Day 1:**
  - Pin the IDLs (git commit). Write decoders for the 10 events used.
  - PumpPortal listener (create + migration). Postgres event table keyed by `(slot, txPosition, ixPath)`.
  - Start the 7-day backfill of CompleteEvents and graduated pools.
  - Verify the (inf) items: post-trade semantics of `TradeEvent` reserves, `base_supply`, BOOST opening reserves.
- **Day 2:** `transactionSubscribe` manager (≤50k accounts) → 1-minute bars → sustained detector → distinct buyers → holder snapshot job.
- **Day 3:** resolver CLI. Spec + RPC replay → outcome + evidence. CI check: DB path == replay path on 20 historical markets.
- **Day 4+:** wire into the market generator and pricing engine. The data side is done.
- **Budget:**
  - Helius Developer $49/month (10M credits, 50 RPC rps [S9]). Expected burn is <1M credits over the week (inf).
  - PumpPortal free tier, plus at most about 1 SOL if trade streams are used.
  - Birdeye free; Dune UI for one-off baseline queries.

**A13. Sources (checked 2026-12-02) and what I could not verify**

| # | Source | URL | Status |
|---|---|---|---|
| S1 | PumpPortal real-time data API | https://pumpportal.fun/data-api/real-time | fetched |
| S2 | PumpPortal fees | https://pumpportal.fun/fees | fetched |
| S3 | PumpPortal FAQ | https://pumpportal.fun/FAQ | fetched |
| S4 | pump-public-docs README | https://github.com/pump-fun/pump-public-docs | fetched (condensed) |
| S5 | Pump program README | https://github.com/pump-fun/pump-public-docs/blob/main/docs/PUMP_PROGRAM_README.md | fetched |
| S6 | PumpSwap README | https://github.com/pump-fun/pump-public-docs/blob/main/docs/PUMP_SWAP_README.md | fetched |
| S7 | Synthetic migration | https://github.com/pump-fun/pump-public-docs/blob/main/docs/SYNTHETIC_MIGRATION.md | fetched |
| S8 | IDLs `pump.json`, `pump_amm.json` | https://github.com/pump-fun/pump-public-docs/tree/main/idl | downloaded via GitHub API; event, account and instruction layouts read directly |
| S9 | Helius plans | https://www.helius.dev/docs/billing/plans | fetched |
| S10 | Helius credits | https://www.helius.dev/docs/billing/credits | fetched |
| S11 | Helius DAS getTokenAccounts | https://www.helius.dev/docs/api-reference/das/gettokenaccounts | fetched; max page size not stated |
| S12 | Helius getTransactionsForAddress | https://www.helius.dev/docs/rpc/gettransactionsforaddress | fetched |
| S13 | Helius historical accounts | https://www.helius.dev/docs/rpc/historical-accounts | fetched |
| S14 | Helius Parsed Events | https://www.helius.dev/docs/parsed-events | fetched |
| S15 | Helius webhooks | https://www.helius.dev/docs/webhooks | fetched |
| S16 | Helius transactionSubscribe | https://www.helius.dev/docs/rpc/websocket/transaction-subscribe | fetched |
| S17 | Helius Parsed Streams "Track Pump.fun Mints" | https://www.helius.dev/docs/parsed-streams/guides/track-pumpfun-mints | search snippet only |
| S18 | Helius "Fetch Pump.fun Mints" | https://www.helius.dev/docs/parsed-events/guides/fetch-pumpfun-mints | search snippet only |
| S19 | Helius blog: token holders (1,000 per call) | https://docs.helius.dev/blog/how-to-get-token-holders-on-solana | search snippet only |
| S20 | Birdeye pricing | https://data.birdeye.so/docs/guides/payment/pricing | fetched |
| S21 | Birdeye access by package | https://data.birdeye.so/docs/guides/data-accessibility-by-packages | fetched |
| S22 | Birdeye OHLCV v3 | https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-ohlcv | fetched |
| S23 | Solana Tracker pricing | https://docs.solanatracker.io/pricing.md | fetched |
| S24 | Solana Tracker pump.fun guide | https://docs.solanatracker.io/guides/pumpfun.md | fetched |
| S25 | Solana Tracker token research | https://docs.solanatracker.io/guides/token-research.md | fetched |
| S26 | Dune data freshness | https://docs.dune.com/data-catalog/data-freshness.md | fetched |
| S27 | Dune API rate limits | https://docs.dune.com/api-reference/overview/rate-limits | fetched |
| S28 | The Block: BOOST and graduation rate (Jul 29, 2026) | https://theblock.co/post/409815/pump-fun-token-graduation-rate-jumps-boost-changes-launch-incentives | fetched |
| S29 | USDC pairs from May 21, 2026 (secondary) | https://www.kucoin.com/news/flash/pump-fun-to-enable-usdc-trading-pairs-for-new-tokens-starting-may-21 | search snippets only |
| S30 | BOOST 17.6 SOL / $2,516 USDC, first 5 minutes (secondary) | https://www.kucoin.com/blog/pump-fun-boost-mode-explained | search snippets only |
| S31 | Mayhem mode: 2B supply, AI agent trading 24h (secondary, Nov 2025) | https://www.theblock.co/post/379285 | search snippets only |
| S32 | Pyth historical prices (API key) | https://docs.pyth.network/price-feeds/use-historical-price-data | fetched |
| S33 | Helius logsSubscribe (one pubkey in `mentions`) | https://www.helius.dev/docs/api-reference/rpc/websocket/logssubscribe | search snippet only (translated page) |

**Could not verify:**
- PumpPortal message schemas, and whether `subscribeTokenTrade` covers PumpSwap trades after migration.
- Helius `getTokenAccounts` maximum page size (blog says 1,000).
- Whether Parsed Events `/scan` accepts a program address.
- Exact BOOST accounting at migration (pool opening reserves), and `base_supply` semantics.
- Whether PumpSwap `create_pool` is truly permissionless (IDL suggests yes; `whitelist_pda` unknown).
- Whether `TradeEvent` reserves are post-trade.
- Current pump.fun tx/day and pump's share of all Solana launches in Dec 2026.
- Other launchpads (Raydium LaunchLab, Meteora DBC, Bags): not researched, because they are out of scope for 6 days.
- The current mayhem-mode mechanics (secondary sources only).
