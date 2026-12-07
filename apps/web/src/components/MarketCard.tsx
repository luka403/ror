"use client";
import Link from "next/link";
import { pct, cents, type BoardMarket } from "@/lib/api";
import { Countdown } from "./Countdown";
import { ListingChip, MarketGlyph, StatusChip } from "./ui";

export function MarketCard({ m }: { m: BoardMarket }) {
  const rows = m.family === "pulse" ? [...m.outcomes].sort((a, b) => (a.line ?? 0) - (b.line ?? 0)) : m.outcomes;
  return (
    <Link
      href={`/m/${m.id}`}
      className="group flex flex-col rounded-2xl border border-line bg-white p-4 transition hover:border-gray-300 hover:shadow-[0_4px_24px_rgba(0,0,0,0.06)]"
    >
      <div className="flex items-start gap-3">
        <MarketGlyph m={m} size={40} />
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink group-hover:underline">{m.title}</div>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {rows.map((o) => (
          <div key={o.key} className="flex items-center gap-3">
            <div className={`min-w-0 flex-1 truncate text-sm ${o.primary ? "font-semibold text-ink" : "text-gray-600"}`}>
              {o.label}
              {o.source === "pool" && <span className="ml-1.5 rounded bg-emerald-50 px-1 text-[10px] font-semibold text-emerald-700" title={`Pool price · model ${pct(o.model ?? o.yes)}`}>pool</span>}
            </div>
            <div className="w-12 text-right text-sm font-bold tabular-nums text-ink">{pct(o.yes)}</div>
            {m.family === "duel" ? (
              <span className={`w-[122px] rounded-md py-1 text-center text-xs font-semibold ${o.key === "a" ? "bg-yes-soft text-yes" : "bg-no-soft text-no"}`}>
                Buy {o.label} {cents(o.yes)}
              </span>
            ) : (
              <div className="flex gap-1.5">
                <span className="w-[58px] rounded-md bg-yes-soft py-1 text-center text-xs font-semibold text-yes">Yes {cents(o.yes)}</span>
                <span className="w-[58px] rounded-md bg-no-soft py-1 text-center text-xs font-semibold text-no">No {cents(1 - o.yes)}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-gray-500">
        <StatusChip m={m} />
        <span className="text-gray-300">·</span>
        <span>
          {m.stat.label} <span className="font-semibold text-gray-700">{m.stat.value}</span>
        </span>
        {m.status === "live" && (
          <>
            <span className="text-gray-300">·</span>
            <span>
              closes <Countdown to={m.tradingEnd} />
            </span>
          </>
        )}
        <span className="ml-auto">
          <ListingChip m={m} />
        </span>
      </div>
    </Link>
  );
}
