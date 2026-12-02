# HACKATHON BRIEF: Trenches Prediction Markets (working name: "Rug or Run")

> Shared context for every agent on this project. Read it fully before answering.
> **Phase 1 = ideation and critique only. Do NOT write code yet.**

---

## 1. The hackathon

- **Event:** Solana Foundation "Perps & Prediction Markets" hackathon (online, one week)
- **Build window:** Dec 1 – Dec 8, 2026
- **Submission deadline:** Tue Dec 8, 2026, 4:00 PM ET (22:00 Belgrade). Judging until ~Dec 15.
- **Prizes:** ~$50,000 main pool (6 ranked prizes) + $1,000 bounty from PREDICT for the best use of their **pm-AMM**
- **Judges / participants:** Phoenix (perps DEX), World (Solana-native prediction market), Solflare (wallet), and others
- **What judges want:** working demos with real user potential, not whitepapers
- **Expected submission (verify on the registration page):** project on Solana (devnet OK), working demo, ≤3 min video, GitHub repo
- **Team:** Luka (senior backend engineer: Node.js/TypeScript, PostgreSQL, AWS, event-driven systems, active memecoin/prediction-market trader) + several AI coding agents

## 2. What we are building

**Prediction markets on the Solana memecoin "trenches" that create, price and resolve themselves.**

1. The system watches on-chain memecoin activity (pump.fun, PumpSwap, other launchpads).
2. It **auto-generates** binary markets on what is happening in the trenches.
3. A **pricing engine** sets each market's line, opening price and liquidity from a statistical model. No hardcoded numbers.
4. Trading uses the **pm-AMM** (dynamic prediction-market AMM by Paradigm; liquidity shrinks toward expiry, so LPs aren't wiped out on short-dated markets).
5. A **deterministic resolver** settles each market from on-chain data and publishes the evidence (slots, tx signatures, script), so anyone can reproduce the result.

**Pitch:** "Markets on the trenches, manipulation-resistant by design: auto-generated, model-priced, math-resolved."

**Why now:** capital is rotating from memecoins into prediction markets. Pump.fun added Polymarket markets to its app (Nov 16, 2026), but those cover sports and world events, not trench-native outcomes. PumpMarket exists for crypto-native outcomes; our edge is automatic generation, model pricing and manipulation resistance.

## 3. Non-negotiable design principles

1. **Deterministic resolution.** Every outcome is computed by a script anyone can re-run over the same slots and get the same answer.
2. **AI may propose, never resolve.** AI can suggest markets, baskets or token pairs at creation time. Resolution is pure math.
3. **Everything is frozen at creation:** universe, basket, token pair, line, window, rules. Rules are public from second one.
4. **"Crossed X" means sustained.** For example, MC ≥ X continuously for N minutes, plus minimum liquidity and minimum unique holders. Single-candle wicks don't count.
5. **Avoid raw volume as a metric.** It is cheap to wash-trade. Prefer market cap (TWAP), liquidity and holder counts. Use volume only with wash-trade filtering.
6. **Market size is capped by manipulation cost.** It must never be profitable to move the underlying to win the market.
7. **Binary markets only** (pm-AMM is binary). To express a distribution, use a **ladder** of binaries (e.g. lines at the 25th, 50th and 75th percentiles).
8. **Lines come from a model, not a constant.** Trench activity swings massively: the pump.fun graduation rate was ~0.2% in May–June 2026, ~1.8% in August, and spiked to 6.7% in late July after an incentive change. A fixed line like "over/under 12" is useless.

## 4. Architecture (draft)

```
[Indexer]        launches, swaps, MC/liquidity/holders time series → Postgres
[Market Generator] proposes markets from templates + current data (AI allowed here)
[Pricing Engine] fair probability, line, ladder, opening price, L0 liquidity
[On-chain]       pm-AMM: create market, trade, resolve, claim (devnet)
[Resolver]       evaluates the market spec at expiry, posts the result + evidence log
[Frontend]       Next.js + Solflare wallet: market list, market detail, buy YES/NO, claim
[Telegram bot]   optional: alerts for new markets
```

Data is read from **mainnet** (real tokens); trading happens on **devnet** with test USDC.

**Every market is a JSON spec** evaluated by one generic resolver. Example:

```json
{
  "universe": { "type": "launchpad", "sources": ["pumpfun", "pumpswap"], "createdAfter": "2026-12-03T00:00Z" },
  "metric": "market_cap",
  "condition": { "op": ">=", "value": 1000000, "sustainedMinutes": 60, "minLiquidityUsd": 50000, "minHolders": 300 },
  "aggregate": "count",
  "window": { "start": "2026-12-03T00:00Z", "end": "2026-12-05T00:00Z" },
  "resolve": { "op": ">", "line": "<set by pricing engine>" }
}
```

A duel is `universe: { type: "fixed", mints: [A, B] }` + `aggregate: "compare"`. A narrative basket is a fixed mint list + `aggregate: "sum_growth"`. **New market type = new spec, not new code.**

### Pricing engine (draft models)
- **Count/rate markets:** expected rate = same-hours baseline over the last 7 days × regime factor (actual vs. expected over the last 6h). Model the count as Poisson / negative binomial. Line = median; ladder at the 25/50/75th percentiles.
- **Price/MC threshold markets:** lognormal: `P(MC_T > K) = Φ( ln(MC_0/K) / (σ·√T) )`, with σ from recent realized volatility (fat tails → be conservative).
- **Duels:** the same formula on the ratio `MC_A / MC_B`, with σ of the ratio.
- **Liquidity:** a pm-AMM implementation exposes a helper that suggests initial liquidity L0 from a budget and sigma. Budget = f(manipulation cost).
- The model only sets the **opening** price. After that, the market discovers the price.

## 5. Candidate market families (current thinking; critique freely)

| | Family | Example | Main risk |
|---|---|---|---|
| A | **Trenches pulse** (ecosystem-wide) | "How many tokens will graduate in the next 24h? Over/under [model line]" / "How many new tokens will hold ≥$1M MC for 1h+ in the next 48h?" | Universe definition; launchpad rule changes mid-market |
| B1 | **Duel** | "WIF vs POPCAT: higher MC (1h TWAP) on Sunday 20:00 UTC?" | Whale of one side |
| B2 | **Vamp** (copy token) | "Will the vamp reach 50% of the original's MC within 48h?" | The vamp dev controls a low-liquidity token; detecting pairs |
| C | **Narrative of the day** | "Will the AI basket outgrow the dog basket tomorrow?" | Narrative membership is subjective → basket frozen at creation |
| D | **Runner of the week/month** | "Will this week's top new token hold MC > $X for 6h?" | Definition of "top"; micro-cap % gains are noise |
| E | **Best devs** | "Dev A vs dev B: whose best token this week has the higher 1h-sustained peak MC?" / "Will dev X's next launch bond within 6h?" | Devs rotate fresh wallets; **the dev controls the outcome (insider)**; self-buying to bond |

**Definitions:**
- **Vamp** = a copy token launched after a trending original (same or similar ticker, name or meme), trying to siphon its attention and liquidity.
- **Bond / graduate** = a token completes its bonding curve and migrates to a DEX pool.

**Reference data (Aug 2026):** ~37,500 pump.fun launches/day, ~660 graduations/day, ~223k distinct deployer wallets per month. One wallet had 13,379 launches with 9 graduations. Existing dev-reputation tools (DevScan, MadeOnSol) score devs by ATH, lifetime volume, migration/bond rate, runner rate and post-bond survival.

**Idea not yet explored:** dev "commitment" markets. A dev betting YES on their own token surviving acts as a public bond, which is a trust signal for traders. Probably post-hackathon.

**Current leaning for the demo:** A (flagship, near-unmanipulable) + B (duel/vamp, the "wow" moment) + C (shows AI at creation) + one D template. E is roadmap, or a tiny capped version.

## 6. Your task (Phase 1)

You have been assigned **one lens** (section 7). Through that lens:

1. **Critique** families A–E: what is strong, what breaks, what to cut.
2. **Propose up to 8 market ideas** (new ones or improved versions of existing ones), ranked best first.
3. **Pick your top 3** for a 6-day build and explain why.
4. Flag anything in this brief you think is **wrong or risky**.

Constraints: 6 days total, one senior backend dev + AI agents, Solana devnet, pm-AMM binary markets, deterministic resolution.

### Required output format (strict, so answers can be merged)

```
## Agent: <your lens>

### Critique of existing families
- A: ...
- B1: ...
- B2: ...
- C: ...
- D: ...
- E: ...

### Market ideas (ranked)
#### 1. <short name>
- Question shown to users: "<one line>"
- Family: A / B1 / B2 / C / D / E / NEW
- Universe: <exactly which tokens/wallets count>
- Metric + resolution rule: <deterministic, precise>
- Window / duration:
- Line / opening price: <how the pricing engine sets it>
- Manipulation vectors + estimated cost to manipulate:
- Insider risk:
- Data needed + likely source: <Helius, PumpPortal, Solana Tracker, Birdeye, Dune, ...>
- Demo appeal (1–5):
- Build effort (S / M / L):
- Verdict: BUILD / MAYBE / ROADMAP

(repeat for each idea)

### My top 3 for the hackathon
1. ... (why)
2. ...
3. ...

### Red flags in the brief
- ...
```

## 7. Lenses (one per agent)

**Agent 1: Degen / trader.** What would trenchers actually bet on, share on X and come back to every day? Fun, virality, vamp culture, KOL culture, fast cycles. Which markets feel native to the trenches and which feel academic?

**Agent 2: Red team / adversary.** Your job is to break things. For every family, find how to manipulate the underlying, exploit the resolver, abuse definitions (sustained MC, holders, liquidity), sybil the universe, insider-trade (devs, vamp creators, whales) or front-run market creation. Estimate the cost of each attack and propose concrete mitigations and parameters.

**Agent 3: Quant / market design.** Pricing models and lines for each family. Are the proposed models sensible for fat-tailed memecoin data? How should the regime factor, the ladder percentiles, σ estimation and window lengths be chosen? How should L0 be sized against manipulation cost? Does each family fit the pm-AMM well? Propose formulas and default parameters.

**Agent 4: On-chain data engineer.** Feasibility in 6 days. For each metric (MC, TWAP, liquidity, unique holders, bonding/graduation events, dev wallet history, vamp detection), say exactly how to compute it, from which source (Helius webhooks/RPC, PumpPortal WebSocket, Solana Tracker API, Birdeye, Dune), with what latency and cost, and what the gotchas are (USDC vs SOL pairs, multiple pools per token, migrations). Propose precise metric definitions the resolver can use.

**Agent 5: Product / judges.** What wins with Phoenix (perps), World (prediction markets) and Solflare (wallet)? Note the hackathon is **perps AND prediction markets**: is there a strong perps tie-in, e.g. hedging a market with Phoenix perps? Outline the 3-minute demo story, the pitch and the differentiation from PumpMarket and Polymarket-on-pump.fun. Which markets demo best live?

**Agent 6 (optional): pm-AMM scout.** Find out which pm-AMM implementation the PREDICT bounty refers to (candidate: github.com/Mattdgn/pm-amm, an Anchor implementation of the Paradigm pm-AMM with an IDL). Report what it supports: market creation, initial price, liquidity (L0), time decay, resolution, claim/redeem, collateral token. Report what we would have to build ourselves (e.g. a thin Anchor program for resolution/claims), and the integration risks for a 6-day build.

---

*After Phase 1, all answers get merged into a final plan: market catalog, spec schema, module split and day-by-day schedule.*
