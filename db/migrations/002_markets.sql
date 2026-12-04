-- Markets we create on pm-AMM (devnet). One row per spec; id = spec sha256.
create table markets (
  spec_hash      text primary key,
  template       text        not null,
  market_id      bigint      not null unique,   -- first 48 bits of spec_hash
  market_pda     text        not null unique,
  cluster        text        not null default 'devnet',
  spec           jsonb       not null,
  pricing        jsonb,
  window_start   timestamptz not null,
  window_end     timestamptz not null,
  trading_end    timestamptz not null,
  resolve_after  timestamptz not null,
  status         text        not null default 'planned', -- planned | created | resolving | resolved | held | failed
  create_sig     text,
  created_at     timestamptz,
  outcome        text,                                -- YES | NO
  evidence       jsonb,
  evidence_hash  text,
  resolve_sig    text,
  resolved_at    timestamptz,
  lp_swept_at    timestamptz,
  note           text
);
create index markets_status on markets (status, resolve_after);
