// Per-market share card. Next serves this as the Open Graph image for /m/[id].
import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { API_URL, pct, type BoardDetail } from "@/lib/api";

export const alt = "Rug or Run market";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  // Dynamic segment: render at request time so a new market doesn't need a rebuild.
  await connection();
  const { id } = await params;
  const market = await loadMarket(id);
  const yes = market?.outcomes.find((o) => o.primary)?.yes ?? market?.outcomes[0]?.yes ?? 0.5;
  const title = market?.title ?? "Rug or Run";
  const yesLabel = `${pct(yes)}`;
  const noLabel = `${pct(1 - yes)}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "white",
          padding: "64px 72px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", fontSize: 32, fontWeight: 800, letterSpacing: -1 }}>
          <span style={{ color: "#0b0d12" }}>RUG</span>
          <span style={{ color: "#d1d5db", marginLeft: 12 }}>or</span>
          <span style={{ color: "#00a86b", marginLeft: 12 }}>RUN</span>
        </div>
        <div
          style={{
            display: "flex",
            marginTop: 36,
            fontSize: 52,
            fontWeight: 800,
            lineHeight: 1.15,
            color: "#0b0d12",
            letterSpacing: -1,
          }}
        >
          {title}
        </div>
        <div style={{ display: "flex", alignItems: "center", marginTop: 40 }}>
          <span style={{ fontSize: 108, fontWeight: 800, color: "#00a86b", letterSpacing: -2 }}>{yesLabel}</span>
          <div style={{ display: "flex", marginLeft: 36 }}>
            <span
              style={{
                display: "flex",
                background: "#e6f7f0",
                color: "#00a86b",
                fontSize: 28,
                fontWeight: 700,
                padding: "12px 22px",
                borderRadius: 999,
              }}
            >
              YES {yesLabel}
            </span>
            <span
              style={{
                display: "flex",
                background: "#fdecec",
                color: "#e5484d",
                fontSize: 28,
                fontWeight: 700,
                padding: "12px 22px",
                borderRadius: 999,
                marginLeft: 12,
              }}
            >
              NO {noLabel}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", marginTop: "auto", fontSize: 24, color: "#6b7280" }}>auto-generated · settled on-chain</div>
      </div>
    ),
    { ...size },
  );
}

async function loadMarket(id: string): Promise<BoardDetail | null> {
  try {
    const res = await fetch(`${API_URL}/api/board/${encodeURIComponent(id)}`, { cache: "no-store", headers: { "ngrok-skip-browser-warning": "1" } });
    if (!res.ok) return null;
    return (await res.json()) as BoardDetail;
  } catch {
    return null;
  }
}
