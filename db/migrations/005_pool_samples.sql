-- pm-AMM pool YES price over time for on-chain markets (board charts). Read from devnet by the
-- API process; the pool price is the market's price once a market is listed.
create table if not exists pool_samples (
  market_pda text not null,
  ts         timestamptz not null,
  yes_price  double precision not null,
  primary key (market_pda, ts)
);
