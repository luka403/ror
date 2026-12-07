// Sample traction, used only when the engine is unreachable or /stats?sample=1 is open.
// Not live numbers. The banner on the page says so.
import type { Stats } from "./api";

export const STATS_STUB: Stats = {
  asOf: "2026-12-06T18:00:00.000Z",
  markets: { created: 18, live: 3, resolved: 12 },
  traders: 11,
  trades: 27,
  volumeUsdc: 575,
  feesUsdc: 11.5,
  daily: [
    { day: "2026-12-01", trades: 4, volumeUsdc: 80, traders: 3 },
    { day: "2026-12-02", trades: 0, volumeUsdc: 0, traders: 0 },
    { day: "2026-12-03", trades: 7, volumeUsdc: 150, traders: 5 },
    { day: "2026-12-04", trades: 2, volumeUsdc: 40, traders: 2 },
    { day: "2026-12-05", trades: 9, volumeUsdc: 210, traders: 6 },
    { day: "2026-12-06", trades: 5, volumeUsdc: 95, traders: 4 },
  ],
  recentTrades: [
    {
      t: "2026-12-06T17:40:00.000Z",
      wallet: "SampleWallet1111111111111111111111111111111111",
      marketId: "SampleMarket111111111111111111111111111111111",
      title: "More than 29.5 pump.fun graduations 21:00–22:00 UTC?",
      side: "yes",
      usdc: 100,
      signature: "SampleSig111111111111111111111111111111111111111111111111111111",
    },
    {
      t: "2026-12-06T16:05:00.000Z",
      wallet: "SampleWallet2222222222222222222222222222222222",
      marketId: "SampleMarket222222222222222222222222222222222",
      title: "FARTCOIN vs PUMP, which finishes the hour ahead?",
      side: "no",
      usdc: 25,
      signature: "SampleSig222222222222222222222222222222222222222222222222222222",
    },
    {
      t: "2026-12-05T22:12:00.000Z",
      wallet: "SampleWallet3333333333333333333333333333333333",
      marketId: "SampleMarket111111111111111111111111111111111",
      title: "More than 29.5 pump.fun graduations 21:00–22:00 UTC?",
      side: "yes",
      usdc: 40,
      signature: "SampleSig333333333333333333333333333333333333333333333333333333",
    },
  ],
};
