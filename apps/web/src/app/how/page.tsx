import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How it works · Rug or Run",
  description: "How a Rug or Run market is created, priced and resolved, and why it trades on pm-AMM.",
};

const steps = [
  {
    n: "1",
    t: "The indexer counts migrations",
    d: "Every pump.fun graduation is a migration to PumpSwap. That transaction touches one withdraw authority, so its signature history on mainnet is the full list. The indexer reads those transactions and keeps the count.",
  },
  {
    n: "2",
    t: "The model sets the line",
    d: "A 7-day same-hour baseline, times a regime factor from the last 48 hours, is the expected count. The count is a negative binomial. The line is the median plus 0.5, so the market opens near 50%.",
  },
  {
    n: "3",
    t: "The market opens on pm-AMM",
    d: "Ten minutes before the window, the generator creates the market and seeds it at the model's price. The same transaction writes the spec hash in a memo, before anyone trades.",
  },
  {
    n: "4",
    t: "People trade",
    d: "Yes and no shares trade against the pool in test mUSDC on Solana devnet. A guest wallet works with no extension. Solflare works too. The pool is capped by what it would cost to rig the outcome.",
  },
  {
    n: "5",
    t: "The resolver counts again",
    d: "After the window, a fresh count from public RPC has to match the indexer's count. Only then does the resolver sign. The resolve transaction posts an evidence hash. Resolution is final.",
  },
  {
    n: "6",
    t: "Anyone can re-check",
    d: "The evidence is public. The same count comes back from:",
  },
];

export default function HowPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-12 px-5 py-10">
      <div>
        <Link href="/" className="text-sm text-gray-400 hover:text-ink">
          Markets
        </Link>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink">How it works</h1>
        <p className="mt-3 text-base leading-relaxed text-gray-600">
          Rug or Run opens prediction markets on the Solana memecoin trenches. Nobody types the question. A model sets the line, pm-AMM holds the trades, and the outcome is a count anyone can re-run.
        </p>
      </div>

      <ol className="space-y-6">
        {steps.map((s) => (
          <li key={s.n} className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">{s.n}</span>
            <div>
              <h2 className="font-semibold text-ink">{s.t}</h2>
              <p className="mt-1 text-sm leading-relaxed text-gray-600">{s.d}</p>
              {s.n === "6" && (
                <pre className="mt-3 overflow-x-auto rounded-xl bg-gray-900 p-3 text-xs text-gray-100">{"pnpm verify -- --market <pda>"}</pre>
              )}
            </div>
          </li>
        ))}
      </ol>

      <section>
        <h2 className="text-xl font-bold text-ink">The line is meant to be a coin flip</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          The line sits at the model's median, so a fair open is about 50%. On the last 24 hourly graduation markets, YES won 10 times (42%) against an average opening price of 47%. Each market page shows that track record: the line the model set before the hour, using only data it had then, next to the count that actually landed.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-bold text-ink">Duels use the same price you hedge with</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          A duel such as FARTCOIN vs PUMP settles on the Phoenix mark price: the median of the adjusted oracle, the Phoenix book and outside perp venues. The hedge panel on the market uses that same mark, and it opens Phoenix so the hedge can be placed there. Reference is the mean of the hour before the start. The end price is the mean of the last 20 minutes. The candles are public, so anyone can re-fetch them.
        </p>
      </section>

      <section className="rounded-3xl bg-gray-50 p-6">
        <h2 className="text-xl font-bold text-ink">Why pm-AMM</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          These markets are created by a script. There is no market maker waiting to quote them.
        </p>
        <ul className="mt-4 space-y-3 text-sm leading-relaxed text-gray-600">
          <li>
            <span className="font-semibold text-ink">An order book would sit empty.</span> Auto-generated markets have no one posting bids. A book with no quotes is not a market.
          </li>
          <li>
            <span className="font-semibold text-ink">LMSR needs a subsidy</span> and is not native to Solana. Someone has to fund the liquidity forever.
          </li>
          <li>
            <span className="font-semibold text-ink">Constant-product pricing is wrong for outcomes.</span> A yes share is worth 1 or 0 at expiry. A constant-product pool does not know that, and it wipes out LPs as expiry approaches.
          </li>
          <li>
            <span className="font-semibold text-ink">pm-AMM is built for this.</span> Its liquidity shrinks toward expiry, so LPs on a one-hour market are not wiped out. It opens at our model's price. The pool is never bigger than the cost of forcing the outcome.
          </li>
        </ul>
      </section>

      <p className="text-sm text-gray-500">
        Devnet play money. The count, the spec hash and the evidence are all on public Solana RPC.
      </p>
    </main>
  );
}
