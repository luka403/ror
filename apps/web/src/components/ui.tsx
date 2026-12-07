"use client";
// Small shared UI pieces: token icon, status chips, probability chart, Yes/No price buttons.
import type { ChartPoint, BoardMarket } from "@/lib/api";
import { cents } from "@/lib/api";
import { Countdown } from "./Countdown";

export function TokenIcon({ src, label, size = 28 }: { src?: string | null; label: string; size?: number }) {
  const initials = label.replace(/^\$/, "").slice(0, 2).toUpperCase();
  // Token images come from creator-set metadata: only load plain https URLs.
  if (src && !/^https:\/\//i.test(src)) src = null;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full bg-gray-100 object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-gray-100 text-[10px] font-bold text-gray-500"
      style={{ width: size, height: size }}
    >
      {initials}
    </span>
  );
}

export function PulseGlyph({ size = 40 }: { size?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600" style={{ width: size, height: size }}>
      <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 12h4l3-8 4 16 3-8h6" />
      </svg>
    </span>
  );
}

export function MarketGlyph({ m, size = 40 }: { m: BoardMarket; size?: number }) {
  if (m.family === "duel" && m.icons.length >= 2)
    return (
      <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
        <span className="absolute left-0 top-0">
          <TokenIcon src={m.icons[0]} label={m.outcomes[0]!.label} size={size * 0.68} />
        </span>
        <span className="absolute bottom-0 right-0 rounded-full ring-2 ring-white">
          <TokenIcon src={m.icons[1]} label={m.outcomes[1]!.label} size={size * 0.68} />
        </span>
      </span>
    );
  return <PulseGlyph size={size} />;
}

export function StatusChip({ m }: { m: BoardMarket }) {
  if (m.status === "live")
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
        <span className="live-dot h-1.5 w-1.5 rounded-full bg-rose-500" /> LIVE
      </span>
    );
  if (m.status === "upcoming")
    return (
      <span className="text-xs font-medium text-gray-500">
        Opens in <Countdown to={Date.parse(m.window.start) - 10 * 60_000} />
      </span>
    );
  if (m.status === "resolved") return <span className="text-xs font-semibold text-gray-700">Resolved {m.onchain?.outcome}</span>;
  return <span className="text-xs font-medium text-gray-500">Closed</span>;
}

export function ListingChip({ m }: { m: BoardMarket }) {
  return m.listing === "onchain" ? (
    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">On-chain</span>
  ) : (
    <span
      className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-500"
      title="Real model price. Lists on pm-AMM devnet as soon as the generator can pay rent."
    >
      Preview
    </span>
  );
}

export function YesNo({ p, size = "sm", labels = ["Yes", "No"] }: { p: number; size?: "sm" | "lg"; labels?: [string, string] }) {
  const base = size === "lg" ? "px-4 py-3 text-base" : "px-3 py-1.5 text-sm";
  return (
    <div className="flex gap-2">
      <span className={`flex-1 rounded-lg bg-yes-soft text-center font-semibold text-yes ${base}`}>
        {labels[0]} {cents(p)}
      </span>
      <span className={`flex-1 rounded-lg bg-no-soft text-center font-semibold text-no ${base}`}>
        {labels[1]} {cents(1 - p)}
      </span>
    </div>
  );
}

/** Probability-over-time line, 0–100% axis, with the window's open/close on the x axis. */
export function ProbChart({ points, reference, start, end, height = 220, color = "#00a86b" }: { points: ChartPoint[]; reference?: ChartPoint[]; start: string; end: string; height?: number; color?: string }) {
  const W = 640;
  const H = height;
  const pad = { l: 8, r: 44, t: 12, b: 24 };
  const t0 = Date.parse(start);
  const t1 = Date.parse(end);
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const y = (p: number) => pad.t + (1 - p) * (H - pad.t - pad.b);
  const path = points.map((pt, i) => `${i ? "L" : "M"}${x(Date.parse(pt.t)).toFixed(1)},${y(pt.p).toFixed(1)}`).join(" ");
  const refPath = (reference ?? []).map((pt, i) => `${i ? "L" : "M"}${x(Date.parse(pt.t)).toFixed(1)},${y(pt.p).toFixed(1)}`).join(" ");
  const last = points.at(-1);
  const area = last ? `${path} L${x(Date.parse(last.t)).toFixed(1)},${y(0)} L${x(Date.parse(points[0]!.t)).toFixed(1)},${y(0)} Z` : "";
  const hh = (t: number) => new Date(t).toISOString().slice(11, 16);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" preserveAspectRatio="none" style={{ height: H }}>
      <defs>
        <linearGradient id="pc-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.18} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map((g) => (
        <g key={g}>
          <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="#eef0f3" strokeDasharray={g === 0.5 ? "4 4" : undefined} />
          <text x={W - pad.r + 6} y={y(g) + 4} fontSize={11} fill="#9ca3af">
            {Math.round(g * 100)}%
          </text>
        </g>
      ))}
      {area && <path d={area} fill="url(#pc-fill)" />}
      {refPath && <path d={refPath} fill="none" stroke="#9ca3af" strokeWidth={1.5} strokeDasharray="5 4" />}
      {path && <path d={path} fill="none" stroke={color} strokeWidth={2.25} strokeLinejoin="round" />}
      {last && <circle cx={x(Date.parse(last.t))} cy={y(last.p)} r={4.5} fill={color} stroke="white" strokeWidth={2} />}
      <text x={pad.l} y={H - 6} fontSize={11} fill="#9ca3af">
        {hh(t0)} UTC
      </text>
      <text x={W - pad.r} y={H - 6} fontSize={11} fill="#9ca3af" textAnchor="end">
        {hh(t1)} UTC
      </text>
      {points.length === 0 && (
        <text x={(W - pad.r) / 2} y={H / 2} fontSize={13} fill="#9ca3af" textAnchor="middle">
          Chart starts when the window opens
        </text>
      )}
    </svg>
  );
}
