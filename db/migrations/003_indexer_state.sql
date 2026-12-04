-- Key/value heartbeat for the indexer (e.g. when the tip was last polled successfully),
-- so "no graduations lately" is distinguishable from "indexer is down".
create table indexer_state (
  key        text primary key,
  value      jsonb       not null,
  updated_at timestamptz not null default now()
);
