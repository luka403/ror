"use client";
import { useEffect, useState } from "react";
import { getJson } from "./api";

/** Poll a JSON endpoint every `ms`. Keeps the last good value on transient errors. */
export function usePoll<T>(path: string | null, ms = 10_000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    const load = () =>
      getJson<T>(path)
        .then((d) => alive && (setData(d), setError(null)))
        .catch((e: Error) => alive && setError(e.message));
    load();
    const t = setInterval(load, ms);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [path, ms]);
  return { data, error };
}
