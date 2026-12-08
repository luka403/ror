# Deploy the web on Vercel

> Not used for the hackathon submission. The app was demoed locally. These are notes for a later hosted version.

The web is `apps/web` in a pnpm workspace. The install has to run from the repo root so `@ror/shared` and the lockfile resolve. Trading stays on devnet. Do not set a mainnet RPC.

Claude still owes the engine's public URL. Until that URL is in `NEXT_PUBLIC_API_URL`, the deployed site will call `http://localhost:8787` and the board will show the offline banner.

## Dashboard

1. Import `https://github.com/luka403/ror`. Branch: `main` (after this branch is merged).
2. Framework preset: **Next.js**.
3. Root Directory: `apps/web`.
4. Include source files outside of the Root Directory: **on**. (New Vercel projects have this on already. It is what lets the build see the workspace root.)
5. Node.js: **22.x**.
6. Install command:

```bash
cd ../.. && pnpm install --filter @ror/web...
```

The `...` installs `@ror/web` and the workspace packages it depends on. `cd ../..` is from `apps/web` back to the repo root.

7. Build command:

```bash
cd ../.. && pnpm --filter @ror/web build
```

8. Output directory: `.next` (the Next.js default, relative to `apps/web`). Leave it.
9. Do not set a custom output or a `next export`.

`apps/web/vercel.json` repeats the install and build commands so a fresh import picks them up.

## Environment

Set these on the Vercel project, for Production and Preview, then redeploy. `NEXT_PUBLIC_*` is inlined at build time, so a change needs a new build.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | The engine's public URL, no trailing slash. Claude provides it. Example shape: `https://<host>` which serves `/api/board` and `/api/stats`. |
| `NEXT_PUBLIC_SITE_URL` | The Vercel URL, no trailing slash. After the first deploy, set this to that URL and redeploy so share links and Open Graph images use it. |
| `NEXT_PUBLIC_DEVNET_RPC` | Optional. Defaults to `https://api.devnet.solana.com`. |

The browser client already sends `ngrok-skip-browser-warning` on API requests, so a free ngrok URL for the engine does not get stuck on ngrok's interstitial page.

## Check after deploy

- `/` shows markets, not the offline banner.
- `/stats` shows the same JSON as `GET /api/stats`.
- `/how` loads.
- `/m/<id>` loads, and view-source contains `og:image` pointing at `https://<site>/m/<id>/opengraph-image`.
- A guest wallet appears without a click. Connect wallet lists Solflare if the extension is installed.

`pnpm --filter @ror/web build` must pass locally before the deploy. Run it from the repo root.
