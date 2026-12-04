"use client";
import { useEffect, useState } from "react";

export function Countdown({ to }: { to: string | number }) {
  const target = typeof to === "number" ? to : Date.parse(to);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return (
    <span className="font-mono tabular-nums">
      {s >= 3600 ? `${Math.floor(s / 3600)}h ` : ""}
      {mm}:{ss}
    </span>
  );
}
