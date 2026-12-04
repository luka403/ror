-- Display-only data for the board (never used for resolution).

-- Token names / logos from DexScreener (and PumpPortal create messages).
create table if not exists token_meta (
  mint        text primary key,
  symbol      text,
  name        text,
  image_url   text,
  price_usd   double precision,
  liquidity_usd double precision,
  market_cap  double precision,
  source      text not null,
  updated_at  timestamptz not null default now()
);

-- Spot price samples for the duel allowlist, recorded by the API process every ~30 s.
-- Display and preview only; M3 resolution uses signed Pyth updates (PLAN §4 M3).
create table if not exists price_samples (
  mint       text not null,
  ts         timestamptz not null,
  price_usd  double precision not null,
  source     text not null,
  primary key (mint, ts)
);
create index if not exists price_samples_ts on price_samples (ts);
