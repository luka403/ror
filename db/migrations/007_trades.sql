-- Every devnet transaction that touched one of our pm-AMM markets, classified from its Anchor
-- instruction log and the signer's token-balance changes. Feeds /api/stats (traction numbers).
create table if not exists market_txs (
  signature   text primary key,
  market_pda  text        not null,
  slot        bigint      not null,
  block_time  timestamptz not null,
  wallet      text        not null,               -- fee payer / signer
  kind        text        not null,               -- swap | claim | lp | create | resolve | other
  side        text,                               -- yes | no (swaps and claims)
  direction   text,                               -- buy | sell (swaps)
  usdc        double precision not null default 0, -- |signer's mUSDC change|
  fee_usdc    double precision not null default 0, -- swap fee (2%), measured from the fee receivers
  ok          boolean     not null
);
create index if not exists market_txs_market on market_txs (market_pda, slot desc);
create index if not exists market_txs_time on market_txs (block_time desc);
