-- Hit Points (mathemagic.net/dice): cloud save by sync code, and the daily leaderboard.
-- Both tables are written and read only through the /api/hp routes with the service role.
-- RLS is on with no policies, so anon and authenticated clients cannot touch them.

create table if not exists public.hp_saves (
  code_hash  text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.hp_saves enable row level security;

create table if not exists public.hp_daily (
  id         bigint generated always as identity primary key,
  day        date not null,
  pid_hash   text not null,
  name       text not null check (char_length(name) between 1 and 14),
  wins       int not null check (wins between 0 and 12),
  losses     int not null check (losses between 0 and 5),
  champ      boolean not null default false,
  team       text not null,
  created_at timestamptz not null default now(),
  unique (day, pid_hash)
);
create index if not exists hp_daily_board_idx on public.hp_daily (day, champ desc, wins desc, losses asc, created_at asc);
alter table public.hp_daily enable row level security;

revoke all on public.hp_saves, public.hp_daily from anon, authenticated;
grant all on public.hp_saves, public.hp_daily to service_role;
