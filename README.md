# Rug or Run

Auto-generated prediction markets on the Solana memecoin trenches: created, priced and resolved automatically from on-chain data, manipulation-resistant by design.

Built for the Solana Foundation **Perps & Prediction Markets** hackathon (Dec 1–8, 2026).

## Status
Phase 1: ideation. See [`HACKATHON_BRIEF.md`](./HACKATHON_BRIEF.md) for the full brief, design principles, candidate market families and agent roles.

## Planned structure
```
packages/shared     market spec schema, types, DB schema, event types
apps/indexer        on-chain data ingestion → Postgres
apps/pricing        lines, ladders, opening prices, L0 liquidity
apps/resolver       deterministic market resolution + evidence log
apps/generator      market proposals from templates (AI allowed here only)
apps/web            Next.js + Solflare frontend
programs/           Anchor program (only if pm-AMM needs a wrapper)
docs/agents/        Phase 1 agent answers
```
