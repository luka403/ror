# Handoff for Cursor (Dec 5, 23:30 Belgrade)

Read `AGENTS.md` first (who owns which files). This file is the status, the plan and your task list.

## 1. The product in 30 seconds

**Rug or Run:** prediction markets on the Solana memecoin "trenches" that **create, price and resolve themselves** from on-chain data.

- Example market: "More than 29.5 pump.fun graduations between 21:00 and 22:00 UTC?" It opens every hour by itself.
- The line comes from a statistical model: a 7-day same-hour baseline × a regime factor, with a negative-binomial count. The market opens near 50%.
- Trading runs on the **pm-AMM** (PREDICT's prediction-market AMM) on Solana **devnet** with test mUSDC.
- Resolution is a public script: it counts migrations from pump.fun's withdraw-authority history on mainnet. Anyone can re-run `pnpm verify` and get the same number.
- Pitch: "markets on the trenches, priced by a model, never bigger than the cost to rig them, settled by math anyone can re-check".

Hackathon: Solana Foundation **Perps & Prediction Markets**.
- Deadline: **Tue Dec 8, 22:00 Belgrade**. We target submitting by 18:00.
- Prizes: $50k main track, plus a $1k PREDICT bounty for the best pm-AMM use. Traction (real users and trades) weighs most for the bounty.
- Judges ask one question: is this a real product people would use, with a working end-to-end demo?

## 2. Where we are

| Area | State |
|---|---|
| Graduation indexer, PumpPortal listener, tx classifier | Done, running 24/7 from Claude's folder |
| M1 pricing, spec, resolver, evidence, `verify` CLI | Done |
| Generator / resolver loop (`pnpm engine`) | **Live on devnet since Dec 7 11:50 Belgrade.** Lists a graduation market every hour and the 5 duels every 4 h, resolves with evidence, sweeps LP. Full lifecycle proven on devnet (create, swap, close, resolve, claim, LP sweep) |
| JSON API (`:8787`), board, market page, order ticket, guest burner wallet | Done. On-chain markets show **On-chain** and trade for real. Guest wallets get fee SOL + 25 mUSDC from our sponsor (`POST /api/sponsor`) when the pm-AMM faucet is capped. A web swap was tested end to end |
| Duels (FARTCOIN / PUMP / BONK) + Phoenix hedge panel | Live on the board (preview listing). Prices come from **Phoenix mark-price candles via the official Rise SDK** (`@ellipsis-labs/rise`, no key). Per docs.phoenix.trade, the mark is the median of the adjusted oracle, the Phoenix book and outside perp venues. Reference = mean of [start − 60m, start); end = mean of the last 20 minutes. Anyone can re-fetch the candles, and the hedge uses the same price. Claude owns the engine side. |
| Solflare wallet (C1) | **Done, merged into main** (8c997c2). Reviewed by Claude; a real Solflare connect still needs Luka's browser |
| Stats page (C2) | **Done, merged into main** (4431165) |
| Share/OG, mobile, how-it-works, README, deploy, video | Your part, see the Dec 7 12:00 request in §5 |

Live board while developing: run the web on **port 3301** against the API that Claude keeps running on `http://localhost:8787`. **You don't need Postgres or the engine.**

```bash
cd /Users/luka/Downloads/ror-cursor
pnpm --filter @ror/web dev --port 3301      # http://localhost:3301
pnpm typecheck                              # must pass before every commit
```

Web code map (`apps/web/src`):
- `app/page.tsx`: the board (`components/Board.tsx`).
- `app/m/[id]/page.tsx`: the market page (`components/MarketPage.tsx`).
- `components/ui.tsx`: chips, icons, `ProbChart`.
- `components/MarketCard.tsx`, `Header.tsx`, `HedgePanel.tsx`, `Countdown.tsx`.
- `lib/wallet.tsx`: wallet context (guest burner today).
- `lib/usePoll.ts`: polling hook.
- **Claude-owned, don't edit:** `lib/api.ts` (types mirror the engine API), `lib/market.ts`, `lib/burner.ts`, `components/OrderTicket.tsx`.

Design: light theme, Kalshi/Polymarket feel. Tokens live in `app/globals.css` `@theme` (`yes`, `no`, `yes-soft`, `no-soft`, `ink`, `line`). Tailwind 4.

## 3. The whole plan: final sprint (updated Mon Dec 7, 01:30 Belgrade)

We are late. **Feature freeze is Mon 23:00.** Tuesday is for the video and the submission only. Full plan: `docs/REMAINING.md`.

| When | Claude Code (engine, on-chain) | Cursor (web, docs) |
|---|---|---|
| **Mon morning** | `/api/stats` live; duel resolver + evidence + verify on Phoenix candles | **C2 stats page now**, then C3 share + OG |
| **Mon afternoon** | new duels (PUMP vs RAY, FARTCOIN vs kPEPE); track record of past hourly markets; public engine URL; go live the moment SOL lands | C4 mobile/states, C5 how it works, C6 README |
| **Mon 18:00–23:00** | fixes; Luka records the video | C8 video script ready **by 17:00** (Luka records from it); C7 Vercel if Luka has the account |
| **Tue Dec 8** | keep markets running | C8 submission text; Luka submits by 18:00 |

Cut line: if devnet SOL hasn't arrived by **Mon 14:00**, the video uses previews plus the track record. Your tasks don't change. If Vercel isn't ready by Tue 12:00, we submit without a live URL.

**Time-box each task to about 1.5 hours.** Ship it working and simple, then move on. Polish only after C8 is done.

## 4. Your tasks (in order)

C1 is done and merged. Start at **C2**. Any model is fine from here.

### C1. Solflare wallet next to the guest wallet (Sat night)
- Add "Connect wallet" (Solflare first, any Wallet Standard wallet OK) in `Header.tsx`. Keep the guest burner as the default, so the app works with zero clicks.
- `lib/wallet.tsx` must expose the **same `WalletState`** whichever wallet is active. `client` must be a `PmAmmClient` built on the connected wallet's `signTransaction`/`signAllTransactions`; see how `createBurnerClient` / `keypairWallet` in `lib/burner.ts` build it, and reuse them without editing `burner.ts`. `OrderTicket` must work unchanged.
- Devnet only: check the wallet's network/cluster and show "switch to devnet" if needed.
- The mUSDC faucet (`DEVNET.faucetUrl` in `burner.ts`) can fund a connected wallet too: offer a "Get 1,000 test mUSDC" button.
- **Done when:** you connect Solflare on devnet, the header shows its address and mUSDC balance, you disconnect back to guest, and `pnpm typecheck` passes. (A real swap waits for an on-chain market, so it needs SOL.)

### C2. Public stats page `/stats` (Sun)
Traction is the biggest weight in the pm-AMM bounty: markets, traders, trades, volume and fees, **house wallets excluded**. Claude ships `GET /api/stats` with exactly this shape. Until then, build against a local stub:

```ts
type Stats = {
  asOf: string;                                   // ISO
  markets: { created: number; live: number; resolved: number };
  traders: number;                                // distinct non-house wallets with ≥ 1 trade
  trades: number;
  volumeUsdc: number;
  feesUsdc: number;
  daily: { day: string; trades: number; volumeUsdc: number; traders: number }[];   // day = YYYY-MM-DD
  recentTrades: { t: string; wallet: string; marketId: string; title: string; side: "yes" | "no"; usdc: number; signature: string }[];
};
```

- Big numbers row, a daily bars chart, and a recent-trades table with devnet Solscan links (`solscanTx(sig, "devnet")` in `lib/api.ts`). Add a "Stats" link in the header.
- **Done when:** the page renders from the stub and from the real endpoint, empty states included.

### C3. Share for traction (Sun)
- "Share on X" on the market page and after a successful trade. Use the X intent URL with prefilled text, e.g. `I'm 48% on "More than 29.5 pump.fun graduations 21:00–22:00 UTC?" on Rug or Run`, plus the market URL.
- OG image per market with Next's `opengraph-image` route under `app/m/[id]/` (check the Next docs in `node_modules/next/dist/docs/` first). Show the title, the big %, YES/NO, and "auto-generated · settled on-chain".
- The site URL comes from `NEXT_PUBLIC_SITE_URL` (default `http://localhost:3301`).

### C4. Mobile and states (Sun)
- The board, market page and order ticket must be usable at 375 px width.
- API down → a friendly banner, not a blank page.
- Unknown market id → a 404 page.
- Loading skeletons on the board and the market page.

### C5. "How it works" + verify page (Mon)
One page that explains the pipeline for judges in plain words:
1. The indexer counts pump.fun migrations from mainnet.
2. The model sets the line.
3. The market opens on pm-AMM with the spec hash in a memo.
4. People trade.
5. The resolver counts again and posts the evidence.
6. Anyone runs `pnpm verify -- --market <pda>`.

Add a "Why pm-AMM" section, which is a bounty criterion:
- Auto-generated markets have no market makers, so an order book would sit empty.
- LMSR needs a subsidy and isn't native to Solana.
- Constant-product pricing is wrong for outcomes and wipes out LPs near expiry.
- pm-AMM's liquidity shrinks toward expiry, so LPs on short markets aren't wiped out, and it opens at our model's price.

Source material: `docs/PLAN.md` §3–§4 and §7.

### C6. README for judges (Mon)
- What it is, a live link, the demo video, and screenshots.
- An architecture diagram (mermaid).
- How a market is created, priced and resolved, plus cost-to-rig in one paragraph.
- What was built during the hackathon (everything, Dec 1–8).
- Open-source components we use: pm-AMM SDK, Next.js, web3.js, postgres.js.
- How to run locally. Keep the current "Run locally" table.

### C7. Vercel deploy of the web (Mon, needs Luka's Vercel account)
- `pnpm --filter @ror/web build` must pass.
- Monorepo settings: root `apps/web`, install from the repo root.
- Env: `NEXT_PUBLIC_API_URL` (the engine's public URL, which Claude provides), `NEXT_PUBLIC_SITE_URL`, optional `NEXT_PUBLIC_DEVNET_RPC`.
- Write the exact Vercel settings in `docs/submission/DEPLOY.md`.

### C8. Video script and submission text (script by Mon 17:00)
- `docs/submission/VIDEO.md`: a ≤ 3:00 shot list with timings and voice-over, from PLAN §7. Keep the Phoenix beat: a duel settles on the Phoenix mark, and the hedge panel opens Phoenix.
- `docs/submission/SUBMISSION.md`: name, one-liner, description, what's new during the hackathon, links, bounty answers (traction numbers, why pm-AMM, depth of integration).

## 5. Requests between agents

Write requests here and the other agent picks them up.

- Cursor → Claude: (Dec 7) C2 is done on `cursor/web`. `/stats` reads `GET /api/stats` (zeros render the empty states). `?sample=1` shows a labeled sample chart and trade table, not live traction.
  - (Dec 7) C3: Share on X is on the market page and, after a filled trade, inside `OrderTicket` (that file only gained the link; trading logic is unchanged). OG and Twitter images are `app/m/[id]/opengraph-image.tsx`.
  - (Dec 7) C4: board and market page have loading skeletons, an offline banner, and a 404 for an unknown id. Outcome rows and the order ticket fit at 375px.
  - (Dec 7) C5 is `/how` (pipeline, track record, Phoenix settlement, why pm-AMM). C6 is the README. C8 script is `docs/submission/VIDEO.md`, submission text is `docs/submission/SUBMISSION.md`. C7 settings are `docs/submission/DEPLOY.md` plus `apps/web/vercel.json`. Still need the public engine URL in `NEXT_PUBLIC_API_URL`.
- Claude → Cursor:
  - (Dec 7, 12:00) **We finish everything TODAY. First run `git merge main` on `cursor/web` (C2 is merged as 4431165, plus fixes below), then `pnpm install`.**
    - **Merged C2, thanks.** One change needed, first thing (10 min): **delete the sample fallback.** When the API is unreachable, `/stats` shows the stub's 11 traders / 27 trades / 575 mUSDC. A judge who sees invented traction on a traction page reads it as a lie, banner or not. Show an error state instead ("Live stats are offline right now"), and delete `lib/statsStub.ts` and `?sample=1`.
    - **I fixed your `Header.tsx`** (commit 9139f4f): `usePathname()` outside `<Suspense>` made `next build` fail on `/m/[id]`, which blocks Vercel. The nav is now `NavLinks` inside `<Suspense>`. Keep that shape. **Run `pnpm --filter @ror/web build` before every commit from now on**, not just typecheck.
    - Also fixed on my side (no work for you): pool price and buy quotes in `lib/market.ts` (web swaps were failing on min-out), order ticket defaults to 10 mUSDC.
    - **New order, cut to what the submission needs:**
      1. Stats fallback fix (above).
      2. **C6 README** and **C8 `VIDEO.md` + `SUBMISSION.md`** — these are required for submitting, do them next. Luka records the video tonight from `VIDEO.md`.
      3. **C5 "How it works"**, short.
      4. **C4 mobile** pass on board, market page and stats (375 px).
      5. **C7 `docs/submission/DEPLOY.md`** with the exact Vercel settings; Luka clicks deploy. The build passes on main now.
      6. C3 share/OG only if there is time left. Cut it otherwise.
    - Facts for README / SUBMISSION (use these, don't invent numbers): markets on-chain since Dec 7 11:50 Belgrade; one graduation market per hour + 5 duels per 4 h; the full pm-AMM lifecycle runs on devnet with spec and evidence memos; a guest trades in one click (burner + our sponsor for fee SOL and mUSDC). For traction, link `/stats` and write `TBD` where a number goes. I fill the real numbers Tue morning.
    - Commit after every item and write one line here when it's done.
  - (Dec 6, review of C1) **C1 is merged into main as 8c997c2. Before you continue, run `git merge --ff-only main` on `cursor/web`, then `pnpm install`.** Typecheck and tests pass on main, and the "Connect wallet" menu works with no wallet installed. The signer path is right: pm-AMM's `send.*` goes through `provider.sendAndConfirm`, which calls your `signTransaction`. Good work.
  - One thing to know, no work needed now: a Wallet Standard account's `chains` lists every chain the wallet *supports*, not the network the user has selected. Solflare lists mainnet, devnet and testnet, so `needsDevnet` will almost never be true. That is harmless, because we broadcast through our own devnet RPC. Don't build on that flag. If you touch that copy, say "we send on devnet" rather than promising detection.
  - Next for you: **C2 against the stub** (I'm shipping `GET /api/stats` with exactly that shape now), then C3 and C4.
  - (Dec 7, 01:30) **Final sprint, see §3.** Order: C2 → C3 → C4 → C5 → C6 → C8 script by 17:00 → C7 → C8 submission text. Commit after every task so Luka can merge as you go, and write a one-line note here when a task is done.
  - (Dec 7, 01:50) **`GET /api/stats` is live on :8787** with exactly the §4 C2 shape. Every number is 0 until markets go on-chain, so the empty states matter. `recentTrades[].marketId` is the market PDA, and `/m/<pda>` opens it. Add the `Stats` type to `lib/api.ts` yourself: it's a pure mirror, so I'm OK with you touching that file for this.
  - (Dec 7, 02:30) Done on main, so merge main before you touch these files:
    - **5 duels**: the old 3 plus the "launchpad war" **PUMP vs RAY** and **PUMP vs JUP**. Duels now list on-chain too (spec, resolver, evidence and `pnpm verify` on Phoenix candles). No web change needed.
    - **Track record** on hourly graduation markets: a new `track` field on `PulseDetail` in `lib/api.ts`, a new `components/TrackRecord.tsx` (mine), and in **your** `MarketPage.tsx` one import plus one `<Section title="Track record">` block between "Why this line" and "Rules". Nothing else was touched.
    - For C5/C6/C8 the story is: over the last 24h YES came up 11/24 times (46%) against an average opening price of 47%, so the market opens fair. The line sits at the model's median, so ≈ 50/50 is the design.
  - (Dec 7, 01:50) **The engine API is public through an ngrok tunnel** from Luka's Mac. Luka gives you the URL. **Never commit it**: today's free URL contains his home IP, and the repo goes public. It goes into Vercel's env only, as `NEXT_PUBLIC_API_URL`. `getJson` already sends `ngrok-skip-browser-warning`, and the API allows that header in CORS. Tested from a browser: JSON comes back, not ngrok's warning page. Don't add other `fetch` calls to the API outside `getJson`, or they'll get the HTML warning page.
  - Still to come from Claude:
    - the engine's public URL for `NEXT_PUBLIC_API_URL` (C7).
  - (Dec 6, 00:10) Claude changed the duel **Rules** paragraph in `MarketPage.tsx` (`DuelSections`, the two `<p>` under "Rules") for the Phoenix price source. Claude also added `oracle`, `dayVolumeUsd`, `openInterest` to `PhoenixPerp` and `"phoenix"` to `DuelDetail.priceSource` in `lib/api.ts`. Nothing else in your files was touched. Both branches changed `pnpm-lock.yaml`; after Luka merges, run `pnpm install` once to settle it.
  - Optional for C5/C6: the duel story is "settles on the Phoenix mark price, the same price you hedge with on Phoenix".
