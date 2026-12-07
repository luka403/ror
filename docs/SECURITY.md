# Security notes

Scope: the engine API, the devnet sponsor, keys, the web app and dependencies. Everything runs on Solana devnet with play money (mUSDC). Reviewed Dec 7.

## Trust model

- The engine's market authority creates, resolves and sweeps every market. Resolution is centralized by design. It is also checkable: the resolve transaction carries an evidence hash, and `pnpm verify -- --market <pda>` recomputes the outcome from public Solana RPC.
- M1 resolves only when two independent counts agree: the indexer database and a fresh replay from public RPC. If they still disagree two hours after the window, the market is held for review and not resolved.
- The guest wallet is a devnet keypair in the browser's localStorage. It never holds real funds.

## Fixed in this review

| Issue | Fix |
|---|---|
| The sponsor rate limit read the first `X-Forwarded-For` entry, which the client controls, so one script could pose as unlimited IPs and drain the sponsor. | The API takes the rightmost entry, which is the one our proxy appends. It listens on 127.0.0.1 only (`API_HOST`), so it can only be reached through that proxy. |
| Sponsor limits were loose. 10 grants of 25 mUSDC per IP per hour could empty it in one hour. | Each grant is now 15 mUSDC. Limits are 3 grants per IP per hour and 6 per day, plus a global cap of 15 grants an hour. The 6-hour cooldown per wallet stays. |
| Postgres was published on all interfaces with the password `ror`. | Docker binds Postgres to 127.0.0.1 only. The password comes from `POSTGRES_PASSWORD`; set a strong one on any server. |
| Other sites could frame the web app. The guest wallet signs without a popup, so that allowed clickjacking. | Every page sends `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff` and a strict referrer policy. |
| Token images are URLs set by token creators. | Only `https://` image URLs load. React escapes all token names and symbols. |
| A rejected promise in the SDK (RPC 429 / ECONNRESET) crashed the engine. | The engine logs such errors and keeps running, and a supervisor loop restarts it if it still dies. |

## Checked, no change needed

- Keys live in `keys/`, which is gitignored and has mode 600. `.env` is gitignored and has mode 600. A scan of the full git history found no keypair arrays, RPC API keys or `.env`.
- Every SQL query is parameterized (postgres.js tagged templates).
- The API is read-only except `POST /api/sponsor`. The sponsor checks that the wallet is a valid on-curve address, caps the request body at 4 KB, runs grants one at a time and keeps a minimum SOL balance. Errors return a generic 500.
- CORS is open (`*`). That is fine because the API is public data with no cookies or auth.
- `pnpm audit --prod` reports 11 advisories, all transitive under `@solana/web3.js` / `@anchor-lang/core` (`toml`, `bigint-buffer`, `stream-json`, `uuid`). None of them parses user input in this app. The web app (Next 16.5, React 19.3) has none.

## Before any mainnet use

Not needed for the hackathon. Required before real money:

- Keep the market authority key in a KMS or hardware signer, not a file on disk. Consider a multisig, or a dispute window before resolution is final.
- Remove the sponsor and the guest wallet, or rebuild them for real funds.
- Get a legal review. Real-money prediction markets are regulated as gambling or derivatives in most jurisdictions.
