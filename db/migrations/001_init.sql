-- Rug or Run: indexer schema v1.
-- Amounts are raw integer units (lamports / token base units) stored as numeric.

-- Every signature that touched pump Global.withdraw_authority. This is the enumeration
-- source for graduations; `kind` is filled once the tx has been fetched and decoded.
create table wa_signatures (
  signature   text primary key,
  slot        bigint      not null,
  block_time  timestamptz,
  failed      boolean     not null,
  kind        text,         -- null = not fetched | migration | noop | failed | other | error
  fetched_at  timestamptz
);
create index wa_signatures_block_time on wa_signatures (block_time);
create index wa_signatures_unfetched on wa_signatures (slot) where kind is null;

-- One row per graduated mint (dedupe by mint: the earliest migration tx wins).
create table graduations (
  mint               text primary key,
  signature          text        not null,
  slot               bigint      not null,
  block_time         timestamptz not null,
  event_ts           timestamptz not null,
  pool               text        not null,
  quote_mint         text        not null,
  bonding_curve      text        not null,
  migrator           text        not null,
  mint_amount        numeric     not null,
  quote_amount       numeric     not null,
  pool_migration_fee numeric     not null,
  pool_base_amount   numeric,
  pool_quote_amount  numeric,
  creator            text,
  is_mayhem          boolean,
  enriched_at        timestamptz
);
create index graduations_block_time on graduations (block_time);
create index graduations_creator on graduations (creator);
create index graduations_unenriched on graduations (block_time) where enriched_at is null;

-- PumpPortal free feed capture (cross-check source + token metadata for the UI).
create table pp_creates (
  mint           text primary key,
  signature      text        not null,
  received_at    timestamptz not null,
  creator        text,
  name           text,
  symbol         text,
  uri            text,
  pool           text,
  is_mayhem      boolean,
  initial_buy    numeric,
  sol_amount     numeric,
  market_cap_sol numeric,
  bonding_curve  text,
  raw            jsonb       not null
);
create index pp_creates_received_at on pp_creates (received_at);
create index pp_creates_creator on pp_creates (creator);

create table pp_migrations (
  signature   text primary key,
  mint        text        not null,
  received_at timestamptz not null,
  pool        text,
  raw         jsonb       not null
);
create index pp_migrations_received_at on pp_migrations (received_at);
create index pp_migrations_mint on pp_migrations (mint);

-- Listener connection sessions, so coverage gaps are explicit instead of silent.
create table listener_sessions (
  id          bigserial primary key,
  source      text        not null,
  started_at  timestamptz not null default now(),
  last_msg_at timestamptz,
  ended_at    timestamptz,
  messages    bigint      not null default 0,
  end_reason  text
);
