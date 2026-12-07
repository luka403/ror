// Share links. The public site URL is NEXT_PUBLIC_SITE_URL, defaulting to the local dev port.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3301").replace(/\/$/, "");

/** X intent with the chance, the market title and the absolute market URL. */
export function xIntent(title: string, chance: string, path: string) {
  const text = `I'm ${chance} on "${title}" on Rug or Run`;
  const url = `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
  return `https://x.com/intent/tweet?${new URLSearchParams({ text, url })}`;
}
