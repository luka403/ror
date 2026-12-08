# Demo video (≤ 3:00)

Record on the local board (`http://localhost:3300`), devnet, with the engine running. If a window is quiet, use a market that is already on-chain and the track record. Do not show a mainnet wallet.

Target length 2:45. Hard stop at 3:00.

## Shot list

### 0:00–0:12 Hook
Solflare's Predict tab and pump.fun, both on sports and majors. Cut to the Rug or Run board.

Voice-over: "None of these let you trade what Solana users trade all day: the trenches. These markets write themselves."

### 0:12–0:32 The board
Scroll the board. Point at one hourly graduation market and one duel. Show the On-chain chip and the auto-generated title. Nobody typed it.

Voice-over: "Every hour the generator opens a market from live pump.fun graduations. Duels are FARTCOIN, PUMP, BONK, RAY and JUP. The question, the line and the open are set before trading starts."

### 0:32–0:55 Why this line
Open the hourly market. Show the big percent, then "Why this line": baseline, regime, expected count, open near 50%. Then the track record: the last 24 hours, YES against the opening price.

Voice-over: "Expected count is a 7-day same-hour baseline times a regime factor. The line is the median, so it opens near a coin flip. Over the last day, YES landed about as often as the open price said it would. Forcing one extra graduation costs more than this pool, so the market is never bigger than the cost to rig it."

### 0:55–1:22 Trade
Connect Solflare on devnet. If it is already on devnet, just connect. Buy Yes for 100 test mUSDC. Show the price move and the signature. Hit Share on X, but do not post unless you mean to.

Voice-over: "Connect a wallet, or skip that and use the guest wallet. Buy Yes. The pool is pm-AMM on devnet, in test mUSDC. The share card already has your percent and the market."

### 1:22–1:48 Phoenix
Open a duel, FARTCOIN vs PUMP or PUMP vs RAY. Show both legs, then the hedge panel: Phoenix mark, funding, and the hedge size. Click through to Phoenix. Say the settlement price out loud.

Voice-over: "This duel settles on the Phoenix mark, the median of the oracle, the book and outside venues. The hedge panel uses that same price. Reference is the hour before the open. The end is the mean of the last 20 minutes. The button opens Phoenix, so the hedge and the market are one price."

### 1:48–2:20 Resolution and verify
If a market has resolved, open Evidence and the resolve transaction. Split the screen with a terminal:

```bash
pnpm verify -- --market <pda>
```

Point at the count matching the page. If nothing has resolved yet, show the rules and the spec hash in the creation memo, and say the verify command is the same count from public RPC.

Voice-over: "After the window the resolver counts the migrations again from mainnet. It signs only if that count matches the index, and it posts the evidence hash. Anyone re-runs one command and gets the same number."

### 2:20–2:40 Stats
Open `/stats`. Read markets, traders, volume and fees. Say house wallets are excluded.

Voice-over: "Stats are the trades that are not ours. Markets, traders, volume, fees. That is the number that matters."

### 2:40–3:00 Close
Back to the board, one wide shot.

Voice-over: "Markets on the trenches, priced by a model, never bigger than the cost to rig them, settled by math anyone can re-check. Built on pm-AMM."

## Must be in the cut

- A market that was not typed by hand.
- The model line and the track record.
- One trade, guest or Solflare, on devnet.
- A duel whose settlement price is the Phoenix mark, and the hedge panel opening Phoenix.
- `pnpm verify` or the evidence memo, said as something anyone can re-run.
- `/stats`, with house wallets excluded.
