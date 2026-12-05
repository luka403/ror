# Agent rules (read before any change)

Two coding agents work on this repo at the same time. These rules keep them out of each other's way.

| Agent | Folder | Branch | Owns |
|---|---|---|---|
| **Claude Code** | `/Users/luka/Downloads/rug-or-run` | `main` | `apps/engine/**`, `apps/spikes/**`, `packages/shared/**`, `db/**`, `.env*`, the API contract, and three web files: `apps/web/src/lib/api.ts`, `apps/web/src/lib/market.ts`, `apps/web/src/components/OrderTicket.tsx` (pm-AMM trading) plus `apps/web/src/lib/burner.ts` |
| **Cursor** | `/Users/luka/Downloads/ror-cursor` (git worktree) | `cursor/web` | everything else in `apps/web/**`, `README.md`, `docs/submission/**`, Vercel config |

- **Stay in your own files.** If you need a change in the other agent's files (a new API field, a new type), write it down under "Requests" in `docs/HANDOFF.md` and carry on with a stub.
- **Start here:** `docs/HANDOFF.md` (status, plan, your task list). Background: `docs/PLAN.md`, `docs/REMAINING.md`, `HACKATHON_BRIEF.md`.
- **Never commit or print secrets.** `.env`, `keys/` and `data/` are gitignored; keep it that way. Never paste a key into code, logs, docs or chat.
- **Git:** commit small, on your own branch, with clear messages. Do not push, force-push, rebase `main`, or merge. Luka merges.
- **Before each commit:** `pnpm typecheck` passes (from the repo root).
- **This Next.js is newer than your training data.** Read `apps/web/AGENTS.md` and the guide in `apps/web/node_modules/next/dist/docs/` before using a Next API you are unsure about.
- **Devnet only.** All trading uses devnet test mUSDC. Never add a mainnet signing path.
- Code, identifiers, comments and docs in English. Luka writes in Serbian; answer him in Serbian.
