# What's left: final sprint (status Mon Dec 7, 01:30 Belgrade)

Deadline **Tue Dec 8, 22:00 Belgrade**. We submit by **Tue 18:00**. About 40 hours left. **Feature freeze Mon 23:00.** Tuesday is for the video, README and submission only.

## 1. What the submission must have

| Item | Required? | Why |
|---|---|---|
| Public GitHub repo | **Yes** | The pm-AMM bounty asks for a public repo. Luka makes `luka403/ror` public on Tue right before submitting. |
| Demo video ≤ 3 min | **Yes** | Judges score the end-to-end demo from it. |
| Live URL | Strongly recommended | It is the only way outside users can trade, and **traction weighs most for the bounty**. The cheap path: web on Vercel, engine on Luka's Mac behind ngrok (ngrok is already installed and logged in). |
| On-chain pm-AMM markets with real trades | **Yes for the bounty** | Blocked on devnet SOL (§2). |

## 2. Blocker: devnet SOL (unchanged, now critical)

The authority `JAhjq5Lg3SU9sju8VoVhYWtTRf9bUNWbj3uAWkH4Y7F3` has 0 SOL. The public RPC faucet now answers "faucet is closed". **Even 2 SOL lets us go live** (about 70 markets at 0.028 SOL each). 10 SOL covers the week to Dec 15.

Fastest human paths (Luka, not an agent):
- The hackathon Discord, Superteam or Solana dev chats: "need 5 devnet SOL for pm-AMM markets, address JAhjq…". People send devnet SOL in minutes.
- Spark / PREDICT Telegram `t.me/sparkdotfun/4496`: they want pm-AMM usage.
- A web faucet as a human: faucet.solana.com, the QuickNode, Alchemy or Helius faucets.

If no SOL by **Mon 14:00**, the video shows previews plus a resolved replay from real data. That is weak for the bounty, but still valid for the main track.

## 3. Work split

### Claude (engine, on-chain), Mon
1. `GET /api/stats` (unblocks Cursor C2).
2. Duel resolver + evidence + `pnpm verify` on Phoenix mark candles (works without SOL; posts on-chain once SOL lands).
3. More markets: new Phoenix duels (launchpad war **PUMP vs RAY**; memes **FARTCOIN vs kPEPE**) and a **track record** of past hourly graduation markets (line vs the real count, from the indexer), shown on the board. It proves the model and gives the video resolved markets even without SOL.
4. Public engine URL via ngrok (after Luka's OK), handed to Cursor for Vercel.
5. **The moment SOL lands:** pm-AMM lifecycle spike, `pnpm engine` live (M1 + duels), burner sponsor (fee SOL + mUSDC), first real trades.

### Cursor (web, docs), Mon → Tue morning
C2 stats page → C3 share + OG → C4 mobile/states → C5 how it works + why pm-AMM → C6 README → C7 Vercel (needs Luka's account) → C8 video script + submission text. Details in `docs/HANDOFF.md`.

### Luka
- **Now:** devnet SOL (§2). Say yes or no to ngrok for the engine. Optional: a Vercel account (email sign-up is fine).
- **Mon 18:00–22:00:** record the video from Cursor's script (C8).
- **Tue:** cut the video, make the repo public, submit by 18:00.

### Cut line (strict)
- No new market families after Mon 18:00. M2 (cohorts) is cut.
- If Vercel isn't ready by Tue 12:00, submit the repo and video without a live URL.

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
