-- Pyth price samples for the duel allowlist (M3 reference and end TWAPs). Each sample keeps the
-- hash of the signed Hermes update it came from; the update itself (Wormhole-signed accumulator
-- payload, base64) is stored once in pyth_updates, so anyone can verify prices without a key.
create table if not exists pyth_updates (
  hash        text primary key,           -- sha256 of the base64 payload
  payload_b64 text not null,
  fetched_at  timestamptz not null default now()
);

create table if not exists pyth_samples (
  feed_id      text not null,
  symbol       text not null,
  publish_time timestamptz not null,
  price        double precision not null, -- price · 10^expo, already scaled
  conf         double precision not null,
  slot         bigint,
  update_hash  text not null references pyth_updates (hash),
  primary key (feed_id, publish_time)
);
create index if not exists pyth_samples_symbol_time on pyth_samples (symbol, publish_time);
