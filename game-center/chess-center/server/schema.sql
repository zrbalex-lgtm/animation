/* Chess Center: online play. Only the chess-center edge function (direct DB connection)
   reads and writes these tables; browsers have no access at all. */
create schema if not exists chess_center;
revoke all on schema chess_center from public, anon, authenticated;

create table chess_center.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  avatar text not null default 'wN:#8b6cff',
  rating int not null default 1200,
  best_rating int not null default 1200,
  games int not null default 0,
  rated_games int not null default 0,
  wins int not null default 0,
  losses int not null default 0,
  draws int not null default 0,
  win_streak int not null default 0,
  best_streak int not null default 0,
  puzzle_rating int not null default 1500,
  puzzles_solved int not null default 0,
  puzzles_failed int not null default 0,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  constraint username_format check (username ~ '^[A-Za-z0-9_]{3,20}$')
);
create unique index profiles_username_lower on chess_center.profiles (lower(username));
create index profiles_rating on chess_center.profiles (rating desc);
create index profiles_puzzle_rating on chess_center.profiles (puzzle_rating desc);

create table chess_center.games (
  id text primary key,
  status text not null default 'open' check (status in ('open','active','finished','aborted')),
  private boolean not null default false,
  invite_code text unique,
  creator_id uuid references chess_center.profiles(id) on delete cascade,
  white_id uuid references chess_center.profiles(id) on delete set null,
  black_id uuid references chess_center.profiles(id) on delete set null,
  rated boolean not null default true,
  base int not null,
  inc int not null default 0,
  moves text[] not null default '{}',
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  white_ms bigint not null default 0,
  black_ms bigint not null default 0,
  turn_started_at timestamptz,
  white_rating int,
  black_rating int,
  white_delta int,
  black_delta int,
  result text,
  reason text,
  draw_offer text check (draw_offer in ('w','b')),
  white_seen timestamptz,
  black_seen timestamptz,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index games_status on chess_center.games (status, created_at desc);
create index games_white on chess_center.games (white_id, ended_at desc);
create index games_black on chess_center.games (black_id, ended_at desc);
create index games_creator on chess_center.games (creator_id);

create table chess_center.seeks (
  user_id uuid primary key references chess_center.profiles(id) on delete cascade,
  base int not null,
  inc int not null,
  rated boolean not null,
  rating int not null,
  created_at timestamptz not null default now(),
  polled_at timestamptz not null default now()
);

create table chess_center.challenges (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references chess_center.profiles(id) on delete cascade,
  to_id uuid not null references chess_center.profiles(id) on delete cascade,
  base int not null,
  inc int not null,
  rated boolean not null,
  color text not null default 'random' check (color in ('w','b','random')),
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','expired')),
  game_id text references chess_center.games(id) on delete set null,
  created_at timestamptz not null default now()
);
create index challenges_to on chess_center.challenges (to_id, status);
create index challenges_from on chess_center.challenges (from_id, status);
create index challenges_game on chess_center.challenges (game_id);

create table chess_center.rating_history (
  id bigserial primary key,
  user_id uuid not null references chess_center.profiles(id) on delete cascade,
  kind text not null check (kind in ('game','puzzle')),
  rating int not null,
  delta int not null,
  game_id text references chess_center.games(id) on delete set null,
  created_at timestamptz not null default now()
);
create index rating_history_user on chess_center.rating_history (user_id, kind, created_at);
create index rating_history_game on chess_center.rating_history (game_id);

create table chess_center.puzzle_attempts (
  user_id uuid not null references chess_center.profiles(id) on delete cascade,
  puzzle_id text not null,
  success boolean not null,
  puzzle_rating int not null,
  rating_after int not null,
  delta int not null,
  created_at timestamptz not null default now(),
  primary key (user_id, puzzle_id)
);

alter table chess_center.profiles enable row level security;
alter table chess_center.games enable row level security;
alter table chess_center.seeks enable row level security;
alter table chess_center.challenges enable row level security;
alter table chess_center.rating_history enable row level security;
alter table chess_center.puzzle_attempts enable row level security;
revoke all on all tables in schema chess_center from public, anon, authenticated;
revoke all on all sequences in schema chess_center from public, anon, authenticated;
alter default privileges in schema chess_center revoke all on tables from public, anon, authenticated;
