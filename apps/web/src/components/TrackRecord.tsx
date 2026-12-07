// The model's last 24 hourly lines against the real counts (engine: board.ts trackRecord).
// A fair model says YES about as often as its average opening price, with a Brier score below 0.25.
import { pct, type TrackRecord } from "@/lib/api";

export function TrackRecordTable({ t }: { t: TrackRecord }) {
  const n = t.rows.length;
  return (
    <div className="rounded-2xl border border-line">
      <div className="grid grid-cols-3 gap-3 border-b border-line p-4">
        <div>
          <div className="text-xs text-gray-500">Resolved YES</div>
          <div className="text-lg font-bold tabular-nums text-ink">
            {t.yes}/{n} <span className="text-sm font-medium text-gray-400">({pct(t.yes / n)})</span>
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Average opening price</div>
          <div className="text-lg font-bold tabular-nums text-ink">{pct(t.meanP0)}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500">Brier score</div>
          <div className="text-lg font-bold tabular-nums text-ink">
            {t.brier.toFixed(3)} <span className="text-sm font-medium text-gray-400">≈ 0.25 by design</span>
          </div>
        </div>
      </div>
      <p className="px-4 pt-3 text-xs leading-relaxed text-gray-500">
        Each row is the line the model set 10 minutes before the hour, using only data it had then, against the real count from the indexer. The line
        sits at the model&apos;s median, so a fair market is a coin flip at open: YES should come up about as often as the average opening price. That is
        the goal, not a weakness.
      </p>
      <div className="max-h-80 overflow-y-auto px-2 pb-2">
        <table className="w-full text-sm tabular-nums">
          <thead className="text-left text-xs text-gray-400">
            <tr>
              <th className="px-2 py-2 font-medium">Hour (UTC)</th>
              <th className="px-2 py-2 font-medium">Line</th>
              <th className="px-2 py-2 font-medium">Opened</th>
              <th className="px-2 py-2 font-medium">Count</th>
              <th className="px-2 py-2 font-medium">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {t.rows.map((r) => (
              <tr key={r.start}>
                <td className="px-2 py-1.5 text-gray-600">
                  {r.start.slice(5, 10)} {r.start.slice(11, 16)}
                  {r.onchain && <span className="ml-1.5 rounded bg-yes-soft px-1 text-[10px] font-semibold text-yes">on-chain</span>}
                </td>
                <td className="px-2 py-1.5">&gt; {r.line}</td>
                <td className="px-2 py-1.5 text-gray-500">{pct(r.p0)}</td>
                <td className="px-2 py-1.5 font-semibold text-ink">{r.count}</td>
                <td className="px-2 py-1.5">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-bold ${r.outcome === "YES" ? "bg-yes-soft text-yes" : "bg-no-soft text-no"}`}>{r.outcome}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
