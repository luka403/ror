# What's left: finish today (status Mon Dec 7, 12:30 Belgrade)

Deadline **Tue Dec 8, 22:00 Belgrade**. Luka wants everything **done today (Mon)**; Tuesday is only for making the repo public and submitting (target 18:00). Submit at hackathons.solana.com/hackathons/perps-and-prediction-markets (Grand track + pm-AMM bounty).

## 1. What the submission must have

| Item | Required? | State |
|---|---|---|
| Public GitHub repo | **Yes** | Private until Tue. Luka flips `luka403/ror` to public right before submitting. |
| Demo video ≤ 3 min | **Yes** | Cursor writes `docs/submission/VIDEO.md`; Luka records tonight. |
| README for judges | **Yes** | Cursor (C6), today. |
| Live URL | Strongly recommended | `next build` passes. Vercel needs Luka's account; engine stays on Luka's Mac behind ngrok, so the Mac must stay on through judging. |
| On-chain pm-AMM markets with real trades | **Yes for the bounty** | ✅ Markets live since Mon 11:50. **Trades from real users still needed.** |

## 2. Done today (Claude)

- ✅ Devnet SOL arrived (5 SOL). Full pm-AMM lifecycle proven on devnet: create + spec memo, swap, swap rejected after close, resolve, player claim, LP sweep.
- ✅ `pnpm engine` live: one graduation market per hour, 5 duels per 4 h, resolve with evidence, LP sweep. Seeds 150 / 50 mUSDC while the pm-AMM faucet is capped. Budget ≈ 0.028 SOL per market, ~1.6 SOL/day, enough past the deadline.
- ✅ Fee sponsor `POST /api/sponsor`: a new guest or Solflare wallet gets 0.01 SOL + 25 mUSDC, so one click is enough to trade. Limits per wallet and per IP.
- ✅ Fixed web swaps: quotes ignored pm-AMM's accrual and overquoted ~5×, so min-out made every web swap fail. Now matches a devnet swap to 6 decimals.
- ✅ Fixed `next build` (Header `usePathname` under Suspense).
- ✅ Merged Cursor's stats page (C2). Our own test wallets are excluded from stats.

## 3. Left for today

### Luka
1. **Get real trades**: send the live link (or the ngrok + local link) to friends / the hackathon Discord / Spark Telegram (`t.me/sparkdotfun/4496`). Every trade from a non-house wallet counts on `/stats`.
2. Vercel: sign up (email is fine) and deploy with Cursor's `DEPLOY.md`. Optional: claim the free static ngrok domain so the URL doesn't change.
3. Evening: record the video from `VIDEO.md`.
4. OK for Claude to push to GitHub (private repo).

### Cursor (web, docs), in this order
Stats fallback fix → C6 README → C8 VIDEO.md + SUBMISSION.md → C5 how it works → C4 mobile → C7 DEPLOY.md → C3 share/OG only if time. Details in `docs/HANDOFF.md` §5 (Dec 7 12:30).

### Claude
- Watch the engine: first graduation market resolves at 13:03 Belgrade, first on-chain duels list at 12:50.
- Review and merge Cursor's commits as they land; run `next build` on main after every merge.
- Tue morning: fill real traction numbers into `SUBMISSION.md`, final `pnpm verify` on a resolved market for the video.

### Cut line (strict)
- No new features after tonight. M2 (cohorts) and share/OG are cut if they don't fit.
- If Vercel isn't up by Tue 12:00, submit the repo and video without a live URL.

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
