// Chess Center backend (Supabase Edge Function "chess-center").
// The only code that can read or write the chess_center schema. It checks who is calling,
// validates every move with chess.js, keeps the clocks, computes Elo, verifies puzzle
// solutions and pushes live updates over Realtime broadcast. Browsers can't change ratings
// or game state any other way.
import postgres from 'npm:postgres@3.4.5';
import { Chess } from 'npm:chess.js@1.4.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });
const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const PUZZLES_URL = Deno.env.get('CC_PUZZLES_URL') || 'https://zrbalex-lgtm.github.io/animation/game-center/chess-center/data/puzzles.json';
const emailFor = (u: string) => `cc.${u.toLowerCase()}@example.com`;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
class HttpError extends Error { constructor(msg: string, public status = 400) { super(msg); } }
const fail = (msg: string, status = 400): never => { throw new HttpError(msg, status); };

// --- constants ---
const TIME_CONTROLS = ['0+0', '60+0', '180+2', '300+0', '600+0', '900+10', '1800+0'];
const DISCONNECT_MS = 60_000;     // a player gone this long can be claimed against
const PROVISIONAL = 20;
const PROFILE_COLS = sql`id, username, avatar, rating, best_rating, games, rated_games, wins, losses, draws, win_streak, best_streak, puzzle_rating, puzzles_solved, puzzles_failed, created_at, last_seen`;
const PUBLIC_COLS = sql`id, username, avatar, rating, games, rated_games, puzzle_rating`;

// --- helpers ---
const shortId = (n = 8) => {
  const a = 'abcdefghijkmnpqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => a[x % a.length]).join('');
};
function checkTc(base: unknown, inc: unknown) {
  const b = Number(base), i = Number(inc);
  if (!TIME_CONTROLS.includes(`${b}+${i}`)) fail('Unknown time control');
  return [b, i];
}
const expected = (a: number, b: number) => 1 / (1 + Math.pow(10, (b - a) / 400));
const kFactor = (ratedGames: number, rating: number) => ratedGames < PROVISIONAL ? 40 : rating >= 2400 ? 10 : 20;

async function broadcast(messages: { topic: string; event: string; payload: unknown }[]) {
  try {
    await fetch(`${SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
      body: JSON.stringify({ messages: messages.map((m) => ({ ...m, private: false })) }),
    });
  } catch (e) {
    console.error('broadcast failed', e);
  }
}
const gameTopic = (id: string) => `cc-game-${id}`;
const userTopic = (id: string) => `cc-user-${id}`;

// Remaining time of both sides right now (the side to move loses the time since its turn began)
function liveClocks(g: any, now = Date.now()) {
  let w = Number(g.white_ms), b = Number(g.black_ms);
  if (g.status === 'active' && g.base > 0 && g.moves.length >= 2 && g.turn_started_at) {
    const spent = now - new Date(g.turn_started_at).getTime();
    if (g.fen.split(' ')[1] === 'w') w -= spent; else b -= spent;
  }
  return { w: Math.max(0, w), b: Math.max(0, b) };
}
function hasMatingMaterial(chess: Chess, color: 'w' | 'b') {
  let minors = 0;
  for (const row of chess.board()) for (const p of row) {
    if (!p || p.color !== color) continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return true;
    minors++;
  }
  return minors - 1 >= 2; // minus the king
}

// Public view of a game for the clients
async function gameView(id: string) {
  const [g] = await sql`
    select g.*, to_jsonb(w) as white, to_jsonb(b) as black
    from chess_center.games g
    left join lateral (select ${PUBLIC_COLS} from chess_center.profiles where id = g.white_id) w on true
    left join lateral (select ${PUBLIC_COLS} from chess_center.profiles where id = g.black_id) b on true
    where g.id = ${id}`;
  if (!g) return null;
  const now = Date.now();
  const clocks = liveClocks(g, now);
  return {
    id: g.id, status: g.status, private: g.private, invite_code: g.invite_code, creator_id: g.creator_id,
    white_id: g.white_id, black_id: g.black_id, white: g.white, black: g.black, rated: g.rated, base: g.base, inc: g.inc,
    moves: g.moves, fen: g.fen, clocks, now, white_rating: g.white_rating, black_rating: g.black_rating,
    white_delta: g.white_delta, black_delta: g.black_delta, result: g.result, reason: g.reason, draw_offer: g.draw_offer,
    white_seen: g.white_seen, black_seen: g.black_seen, created_at: g.created_at, started_at: g.started_at, ended_at: g.ended_at,
  };
}

// Ends a game inside a transaction: result, Elo, stats, history. Returns the rating deltas.
async function finishGame(tx: any, g: any, result: string, reason: string) {
  const deltas: { w: number | null; b: number | null } = { w: null, b: null };
  const [w] = await tx`select * from chess_center.profiles where id = ${g.white_id} for update`;
  const [b] = await tx`select * from chess_center.profiles where id = ${g.black_id} for update`;
  const sw = result === '1-0' ? 1 : result === '0-1' ? 0 : 0.5;
  const rated = g.rated && g.moves.length >= 2 && w && b;
  if (rated) {
    deltas.w = Math.round(kFactor(w.rated_games, w.rating) * (sw - expected(w.rating, b.rating)));
    deltas.b = Math.round(kFactor(b.rated_games, b.rating) * ((1 - sw) - expected(b.rating, w.rating)));
  }
  for (const [p, score, delta] of [[w, sw, deltas.w], [b, 1 - sw, deltas.b]] as const) {
    if (!p) continue;
    const newRating = rated ? Math.max(100, p.rating + (delta as number)) : p.rating;
    const win = score === 1, loss = score === 0;
    const streak = win ? p.win_streak + 1 : score === 0.5 ? p.win_streak : 0;
    await tx`update chess_center.profiles set
      rating = ${newRating}, best_rating = greatest(best_rating, ${newRating}),
      games = games + 1, rated_games = rated_games + ${rated ? 1 : 0},
      wins = wins + ${win ? 1 : 0}, losses = losses + ${loss ? 1 : 0}, draws = draws + ${!win && !loss ? 1 : 0},
      win_streak = ${streak}, best_streak = greatest(best_streak, ${streak})
      where id = ${p.id}`;
    if (rated) await tx`insert into chess_center.rating_history (user_id, kind, rating, delta, game_id) values (${p.id}, 'game', ${newRating}, ${delta}, ${g.id})`;
  }
  await tx`update chess_center.games set status = 'finished', result = ${result}, reason = ${reason}, ended_at = now(),
    white_delta = ${deltas.w}, black_delta = ${deltas.b}, draw_offer = null, white_ms = ${g.white_ms}, black_ms = ${g.black_ms}
    where id = ${g.id}`;
  return deltas;
}

// Locks a game the caller plays in; returns the row and the caller's color
async function lockMyGame(tx: any, id: string, uid: string) {
  const [g] = await tx`select * from chess_center.games where id = ${String(id)} for update`;
  if (!g) fail('Game not found', 404);
  const color = g.white_id === uid ? 'w' : g.black_id === uid ? 'b' : null;
  if (!color) fail('You are not playing in this game', 403);
  return { g, color: color as 'w' | 'b' };
}
// If the side to move has run out of time, finish the game; returns true when it did
async function flagIfTimeout(tx: any, g: any) {
  if (g.status !== 'active' || g.base === 0 || g.moves.length < 2) return false;
  const clocks = liveClocks(g);
  const side = g.fen.split(' ')[1];
  if (clocks[side as 'w' | 'b'] > 0) return false;
  g[side === 'w' ? 'white_ms' : 'black_ms'] = 0;
  const other = side === 'w' ? 'b' : 'w';
  const chess = new Chess(g.fen);
  const draw = !hasMatingMaterial(chess, other);
  await finishGame(tx, g, draw ? '1/2-1/2' : other === 'w' ? '1-0' : '0-1', draw ? 'timeout vs insufficient material' : 'timeout');
  return true;
}

// Creates an active game between two players
async function startGame(tx: any, a: any, b: any, opts: { base: number; inc: number; rated: boolean; aColor?: string }) {
  const aWhite = opts.aColor === 'w' ? true : opts.aColor === 'b' ? false : Math.random() < 0.5;
  const white = aWhite ? a : b, black = aWhite ? b : a;
  const id = shortId();
  const ms = opts.base * 1000;
  await tx`insert into chess_center.games (id, status, creator_id, white_id, black_id, rated, base, inc, white_ms, black_ms, white_rating, black_rating, started_at, turn_started_at, white_seen, black_seen)
    values (${id}, 'active', ${a.id}, ${white.id}, ${black.id}, ${opts.rated}, ${opts.base}, ${opts.inc}, ${ms}, ${ms}, ${white.rating}, ${black.rating}, now(), now(), now(), now())`;
  return id;
}

// Server-side puzzle solution check
let bundled: any[] | null = null;
async function loadPuzzle(p: any) {
  if (p.source === 'lichess') {
    const lid = String(p.lichessId || '').replace(/[^A-Za-z0-9]/g, '');
    if (!lid) fail('Bad puzzle id');
    const res = await fetch(`https://lichess.org/api/puzzle/${lid}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) fail('Puzzle not found');
    const d = await res.json();
    const c = new Chess();
    c.loadPgn(d.game.pgn);
    const hist = c.history({ verbose: true });
    const opp = hist[d.puzzle.initialPly];
    const b = new Chess();
    for (let i = 0; i < d.puzzle.initialPly; i++) b.move(hist[i].san);
    return { id: 'li_' + lid, fen: b.fen(), moves: [opp.from + opp.to + (opp.promotion || ''), ...d.puzzle.solution], rating: d.puzzle.rating };
  }
  if (!bundled) {
    const res = await fetch(PUZZLES_URL);
    bundled = res.ok ? await res.json() : [];
  }
  const found = bundled!.find((x) => x.id === p.id);
  if (!found) fail('Puzzle not found');
  return found;
}
function solvedCorrectly(puzzle: any, attempt: string[]) {
  const c = new Chess(puzzle.fen);
  const m = puzzle.moves;
  c.move({ from: m[0].slice(0, 2), to: m[0].slice(2, 4), promotion: m[0][4] || undefined });
  let k = 0;
  for (let i = 1; i < m.length; i += 2) {
    const u = attempt[k++];
    if (!u) return false;
    let mv;
    try { mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }); } catch { return false; }
    if (c.isCheckmate()) return true;        // any mate is a solution
    if (u !== m[i]) return false;
    if (i + 1 < m.length) c.move({ from: m[i + 1].slice(0, 2), to: m[i + 1].slice(2, 4), promotion: m[i + 1][4] || undefined });
  }
  return true;
}

// --- actions ---
type Ctx = { uid: string | null; body: any };
const needUser = (ctx: Ctx) => ctx.uid || fail('Please log in', 401);

const actions: Record<string, (ctx: Ctx) => Promise<unknown>> = {
  async signup({ body }) {
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) fail('Username: 3–20 letters, digits or _');
    if (password.length < 6 || password.length > 72) fail('Password: 6–72 characters');
    const [taken] = await sql`select 1 from chess_center.profiles where lower(username) = lower(${username})`;
    if (taken) fail('That username is taken');
    const { data, error } = await admin.auth.admin.createUser({ email: emailFor(username), password, email_confirm: true, user_metadata: { app: 'chess-center', username } });
    if (error || !data.user) fail(error?.message?.includes('already') ? 'That username is taken' : 'Could not create the account');
    try {
      await sql`insert into chess_center.profiles (id, username) values (${data.user!.id}, ${username})`;
    } catch {
      await admin.auth.admin.deleteUser(data.user!.id);
      fail('That username is taken');
    }
    return { ok: true };
  },

  async me(ctx) {
    const uid = needUser(ctx);
    const [p] = await sql`update chess_center.profiles set last_seen = now() where id = ${uid} returning ${PROFILE_COLS}`;
    if (!p) fail('No Chess Center profile for this account', 404);
    return { profile: p };
  },

  async update_profile(ctx) {
    const uid = needUser(ctx);
    const avatar = String(ctx.body.avatar || '');
    if (!/^[wb][KQRBNP]:#[0-9a-fA-F]{6}$/.test(avatar)) fail('Bad avatar');
    await sql`update chess_center.profiles set avatar = ${avatar} where id = ${uid}`;
    return { ok: true };
  },

  async profile({ body }) {
    const [p] = await sql`select ${PROFILE_COLS} from chess_center.profiles where lower(username) = lower(${String(body.username || '')})`;
    if (!p) fail('Player not found', 404);
    const history = await sql`select rating, delta, created_at from chess_center.rating_history where user_id = ${p.id} and kind = 'game' order by created_at limit 500`;
    const puzzleHistory = await sql`select rating_after as rating, delta, created_at from chess_center.puzzle_attempts where user_id = ${p.id} order by created_at limit 500`;
    const recent = await gamesOf(p.id, 10);
    return { profile: p, history, puzzleHistory, recent };
  },

  async search({ body }) {
    const q = String(body.q || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20);
    const players = await sql`select ${PUBLIC_COLS}, wins, losses, draws, last_seen from chess_center.profiles
      where ${q ? sql`username ilike ${q + '%'}` : sql`true`} order by ${q ? sql`length(username), username` : sql`last_seen desc`} limit 30`;
    return { players };
  },

  async leaderboard({ body }) {
    const kind = String(body.kind || 'rating');
    const order = { rating: sql`rating desc`, puzzle: sql`puzzle_rating desc`, wins: sql`wins desc, rating desc`, streak: sql`best_streak desc, rating desc` }[kind] || fail('Unknown board');
    const where = { rating: sql`rated_games > 0`, puzzle: sql`puzzles_solved + puzzles_failed > 0`, wins: sql`wins > 0`, streak: sql`best_streak > 0` }[kind]!;
    const players = await sql`select ${PUBLIC_COLS}, wins, losses, draws, best_streak, puzzles_solved, puzzles_failed from chess_center.profiles where ${where} order by ${order} limit 50`;
    return { players };
  },

  async games_of({ body }) {
    const [p] = await sql`select id from chess_center.profiles where lower(username) = lower(${String(body.username || '')})`;
    if (!p) fail('Player not found', 404);
    return { games: await gamesOf(p.id, Math.min(200, Number(body.limit) || 50)) };
  },

  async game(ctx) {
    const id = String(ctx.body.id || '');
    // a player looking at the game counts as "connected"
    if (ctx.uid) {
      await sql`update chess_center.games set
        white_seen = case when white_id = ${ctx.uid} then now() else white_seen end,
        black_seen = case when black_id = ${ctx.uid} then now() else black_seen end
        where id = ${id} and status in ('open','active') and (white_id = ${ctx.uid} or black_id = ${ctx.uid})`;
    }
    const g = await gameView(id);
    if (!g) fail('Game not found', 404);
    return { game: g };
  },

  async lobby(ctx) {
    const open = await sql`select g.id, g.base, g.inc, g.rated, g.created_at, g.white_id, g.black_id, to_jsonb(p) as creator
      from chess_center.games g join lateral (select ${PUBLIC_COLS} from chess_center.profiles where id = g.creator_id) p on true
      where g.status = 'open' and not g.private and g.created_at > now() - interval '30 minutes'
      order by g.created_at desc limit 30`;
    const [{ seeking }] = await sql`select count(*)::int as seeking from chess_center.seeks where polled_at > now() - interval '20 seconds'`;
    const [{ playing }] = await sql`select count(*)::int as playing from chess_center.games where status = 'active' and started_at > now() - interval '3 hours'`;
    const active = ctx.uid ? await activeGames(ctx.uid) : [];
    return { open, seeking, playing, active };
  },

  async active_games(ctx) { return { games: await activeGames(needUser(ctx)) }; },

  // Quick pairing: join the queue, or get paired with someone close in rating
  async seek(ctx) {
    const uid = needUser(ctx);
    const [base, inc] = checkTc(ctx.body.base, ctx.body.inc);
    if (base === 0) fail('Quick pairing needs a time control');
    const rated = ctx.body.rated !== false;
    const res: any = await sql.begin(async (tx: any) => {
      await tx`select pg_advisory_xact_lock(424242)`;
      const [me] = await tx`select * from chess_center.profiles where id = ${uid}`;
      await tx`delete from chess_center.seeks where polled_at < now() - interval '20 seconds'`;
      const [mine] = await tx`insert into chess_center.seeks (user_id, base, inc, rated, rating) values (${uid}, ${base}, ${inc}, ${rated}, ${me.rating})
        on conflict (user_id) do update set polled_at = now(),
          created_at = case when seeks.base = excluded.base and seeks.inc = excluded.inc and seeks.rated = excluded.rated then seeks.created_at else now() end,
          base = excluded.base, inc = excluded.inc, rated = excluded.rated, rating = excluded.rating
        returning *, extract(epoch from now() - created_at)::int as waited`;
      // the range widens the longer anyone waits: ±100, +50 every 5 s, up to ±800
      const range = Math.min(800, 100 + Math.floor(mine.waited / 5) * 50);
      const [opp] = await tx`select s.*, extract(epoch from now() - s.created_at)::int as waited from chess_center.seeks s
        where s.user_id <> ${uid} and s.base = ${base} and s.inc = ${inc} and s.rated = ${rated}
          and abs(s.rating - ${me.rating}) <= greatest(${range}, least(800, 100 + (extract(epoch from now() - s.created_at)::int / 5) * 50))
        order by abs(s.rating - ${me.rating}) limit 1`;
      if (!opp) return { waiting: true, range };
      const [other] = await tx`select * from chess_center.profiles where id = ${opp.user_id}`;
      await tx`delete from chess_center.seeks where user_id in (${uid}, ${opp.user_id})`;
      const id = await startGame(tx, me, other, { base, inc, rated });
      return { game_id: id, notify: opp.user_id };
    });
    if (res.notify) await broadcast([{ topic: userTopic(res.notify), event: 'game_start', payload: { id: res.game_id } }]);
    return { game_id: res.game_id, waiting: res.waiting, range: res.range };
  },

  async cancel_seek(ctx) {
    await sql`delete from chess_center.seeks where user_id = ${needUser(ctx)}`;
    return { ok: true };
  },

  // Open game in the lobby, or a private one joined with an invite link/code
  async create_game(ctx) {
    const uid = needUser(ctx);
    const [base, inc] = checkTc(ctx.body.base, ctx.body.inc);
    const rated = ctx.body.rated !== false;
    const priv = !!ctx.body.private;
    const color = ['w', 'b'].includes(ctx.body.color) ? ctx.body.color : Math.random() < 0.5 ? 'w' : 'b';
    const [{ n }] = await sql`select count(*)::int as n from chess_center.games where creator_id = ${uid} and status = 'open'`;
    if (n >= 3) fail('You already have 3 open games');
    const id = shortId();
    const code = priv ? shortId(6).toUpperCase() : null;
    const ms = base * 1000;
    await sql`insert into chess_center.games (id, status, private, invite_code, creator_id, white_id, black_id, rated, base, inc, white_ms, black_ms)
      values (${id}, 'open', ${priv}, ${code}, ${uid}, ${color === 'w' ? uid : null}, ${color === 'b' ? uid : null}, ${rated}, ${base}, ${inc}, ${ms}, ${ms})`;
    return { id, code };
  },

  async join_game(ctx) {
    const uid = needUser(ctx);
    const res = await sql.begin(async (tx: any) => {
      const key = String(ctx.body.code || ctx.body.id || '').trim();
      const [g] = ctx.body.code
        ? await tx`select * from chess_center.games where invite_code = ${key.toUpperCase()} for update`
        : await tx`select * from chess_center.games where id = ${key} for update`;
      if (!g) fail('Game not found', 404);
      if (g.white_id === uid || g.black_id === uid) return { id: g.id };
      if (g.status !== 'open') fail('This game has already started');
      const [me] = await tx`select * from chess_center.profiles where id = ${uid}`;
      const [creator] = await tx`select * from chess_center.profiles where id = ${g.creator_id}`;
      const white = g.white_id ? creator : me, black = g.white_id ? me : creator;
      await tx`update chess_center.games set status = 'active', white_id = ${white.id}, black_id = ${black.id},
        white_rating = ${white.rating}, black_rating = ${black.rating}, started_at = now(), turn_started_at = now(),
        white_seen = now(), black_seen = now() where id = ${g.id}`;
      return { id: g.id, notify: g.creator_id };
    });
    if (res.notify) {
      await broadcast([{ topic: userTopic(res.notify), event: 'game_start', payload: { id: res.id } },
        { topic: gameTopic(res.id), event: 'update', payload: { id: res.id } }]);
    }
    return { id: res.id };
  },

  async challenge(ctx) {
    const uid = needUser(ctx);
    const [base, inc] = checkTc(ctx.body.base, ctx.body.inc);
    const [to] = await sql`select id, username from chess_center.profiles where lower(username) = lower(${String(ctx.body.username || '')})`;
    if (!to) fail('Player not found', 404);
    if (to.id === uid) fail('You cannot challenge yourself');
    const [{ n }] = await sql`select count(*)::int as n from chess_center.challenges where from_id = ${uid} and status = 'pending' and created_at > now() - interval '1 day'`;
    if (n >= 5) fail('You already have 5 pending challenges');
    await sql`update chess_center.challenges set status = 'cancelled' where from_id = ${uid} and to_id = ${to.id} and status = 'pending'`;
    const color = ['w', 'b'].includes(ctx.body.color) ? ctx.body.color : 'random';
    const [c] = await sql`insert into chess_center.challenges (from_id, to_id, base, inc, rated, color)
      values (${uid}, ${to.id}, ${base}, ${inc}, ${ctx.body.rated !== false}, ${color}) returning id`;
    await broadcast([{ topic: userTopic(to.id), event: 'challenge', payload: { id: c.id } }]);
    return { id: c.id };
  },

  async challenge_respond(ctx) {
    const uid = needUser(ctx);
    const res = await sql.begin(async (tx: any) => {
      const [c] = await tx`select * from chess_center.challenges where id = ${String(ctx.body.id)} for update`;
      if (!c || c.to_id !== uid) fail('Challenge not found', 404);
      if (c.status !== 'pending') fail('This challenge is no longer open');
      if (Date.now() - new Date(c.created_at).getTime() > 86400_000) {
        await tx`update chess_center.challenges set status = 'expired' where id = ${c.id}`;
        fail('This challenge has expired');
      }
      if (!ctx.body.accept) {
        await tx`update chess_center.challenges set status = 'declined' where id = ${c.id}`;
        return { from: c.from_id, game_id: null };
      }
      const [from] = await tx`select * from chess_center.profiles where id = ${c.from_id}`;
      const [me] = await tx`select * from chess_center.profiles where id = ${uid}`;
      const id = await startGame(tx, from, me, { base: c.base, inc: c.inc, rated: c.rated, aColor: c.color === 'random' ? undefined : c.color });
      await tx`update chess_center.challenges set status = 'accepted', game_id = ${id} where id = ${c.id}`;
      return { from: c.from_id, game_id: id };
    });
    const msgs = [{ topic: userTopic(res.from), event: 'challenge_update', payload: { accepted: !!res.game_id, game_id: res.game_id } }];
    if (res.game_id) msgs.push({ topic: userTopic(res.from), event: 'game_start', payload: { id: res.game_id } } as any);
    await broadcast(msgs);
    return { game_id: res.game_id };
  },

  async challenge_cancel(ctx) {
    const uid = needUser(ctx);
    const [c] = await sql`update chess_center.challenges set status = 'cancelled' where id = ${String(ctx.body.id)} and from_id = ${uid} and status = 'pending' returning to_id`;
    if (c) await broadcast([{ topic: userTopic(c.to_id), event: 'challenge_update', payload: {} }]);
    return { ok: true };
  },

  async my_challenges(ctx) {
    const uid = needUser(ctx);
    await sql`update chess_center.challenges set status = 'expired' where status = 'pending' and created_at < now() - interval '1 day' and (from_id = ${uid} or to_id = ${uid})`;
    const challenges = await sql`select c.*, to_jsonb(f) as from_user, to_jsonb(t) as to_user from chess_center.challenges c
      join lateral (select ${PUBLIC_COLS} from chess_center.profiles where id = c.from_id) f on true
      join lateral (select ${PUBLIC_COLS} from chess_center.profiles where id = c.to_id) t on true
      where (c.from_id = ${uid} or c.to_id = ${uid}) and (c.status = 'pending' or c.created_at > now() - interval '10 minutes')
      order by c.created_at desc limit 30`;
    return { challenges };
  },

  async move(ctx) {
    const uid = needUser(ctx);
    const uci = String(ctx.body.move || '');
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) fail('Bad move');
    const out = await sql.begin(async (tx: any) => {
      const { g, color } = await lockMyGame(tx, ctx.body.id, uid);
      if (g.status !== 'active') fail('The game is over');
      // the client says which move number it is answering, so a stale retry can't play twice
      if (ctx.body.ply !== undefined && Number(ctx.body.ply) !== g.moves.length) fail('Out of sync — reloading the game', 409);
      if (await flagIfTimeout(tx, g)) return { over: true };
      const chess = new Chess(g.fen);
      if (chess.turn() !== color) fail('Not your turn');
      let mv;
      try { mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined }); } catch { mv = null; }
      if (!mv) return fail('Illegal move');
      // clocks: the first move of each side is free
      const now = Date.now();
      let wms = Number(g.white_ms), bms = Number(g.black_ms);
      if (g.base > 0 && g.moves.length >= 2) {
        const spent = now - new Date(g.turn_started_at).getTime();
        if (color === 'w') wms = wms - spent + g.inc * 1000; else bms = bms - spent + g.inc * 1000;
      }
      const moves = [...g.moves, mv.from + mv.to + (mv.promotion || '')];
      // threefold repetition needs the history: replay the moves
      const full = new Chess();
      for (const u of moves) full.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
      await tx`update chess_center.games set moves = ${moves}, fen = ${full.fen()}, white_ms = ${wms}, black_ms = ${bms},
        turn_started_at = now(), draw_offer = case when draw_offer = ${color} then draw_offer else null end,
        ${color === 'w' ? sql`white_seen` : sql`black_seen`} = now() where id = ${g.id}`;
      Object.assign(g, { moves, fen: full.fen(), white_ms: wms, black_ms: bms });
      let end = null;
      if (full.isCheckmate()) end = [color === 'w' ? '1-0' : '0-1', 'checkmate'];
      else if (full.isStalemate()) end = ['1/2-1/2', 'stalemate'];
      else if (full.isInsufficientMaterial()) end = ['1/2-1/2', 'insufficient material'];
      else if (full.isThreefoldRepetition()) end = ['1/2-1/2', 'threefold repetition'];
      else if (full.isDraw()) end = ['1/2-1/2', '50-move rule'];
      if (end) await finishGame(tx, g, end[0], end[1]);
      return { over: !!end };
    });
    const game = await gameView(String(ctx.body.id));
    await broadcast([{ topic: gameTopic(game!.id), event: 'update', payload: { game } }]);
    return { game, ...out };
  },

  async resign(ctx) {
    const uid = needUser(ctx);
    await sql.begin(async (tx: any) => {
      const { g, color } = await lockMyGame(tx, ctx.body.id, uid);
      if (g.status !== 'active') fail('The game is over');
      Object.assign(g, liveClocksToRow(g));
      await finishGame(tx, g, color === 'w' ? '0-1' : '1-0', (color === 'w' ? 'white' : 'black') + ' resigned');
    });
    return await pushGame(String(ctx.body.id));
  },

  async draw(ctx) {
    const uid = needUser(ctx);
    const what = String(ctx.body.what || 'offer');
    await sql.begin(async (tx: any) => {
      const { g, color } = await lockMyGame(tx, ctx.body.id, uid);
      if (g.status !== 'active') fail('The game is over');
      if (what === 'offer') {
        if (g.draw_offer && g.draw_offer !== color) {
          Object.assign(g, liveClocksToRow(g));
          await finishGame(tx, g, '1/2-1/2', 'draw agreed');
        } else if (g.moves.length < 2) fail('Make a move first');
        else await tx`update chess_center.games set draw_offer = ${color} where id = ${g.id}`;
      } else if (what === 'accept') {
        if (!g.draw_offer || g.draw_offer === color) fail('There is no draw offer');
        Object.assign(g, liveClocksToRow(g));
        await finishGame(tx, g, '1/2-1/2', 'draw agreed');
      } else if (what === 'decline') {
        await tx`update chess_center.games set draw_offer = null where id = ${g.id} and draw_offer is distinct from ${color}`;
      } else fail('Bad draw action');
    });
    return await pushGame(String(ctx.body.id));
  },

  // Win on time or because the opponent left
  async claim(ctx) {
    const uid = needUser(ctx);
    await sql.begin(async (tx: any) => {
      const { g, color } = await lockMyGame(tx, ctx.body.id, uid);
      if (g.status !== 'active') return;
      if (await flagIfTimeout(tx, g)) return;
      const opp = color === 'w' ? 'b' : 'w';
      const seen = g[opp === 'w' ? 'white_seen' : 'black_seen'];
      if (seen && Date.now() - new Date(seen).getTime() > DISCONNECT_MS) {
        Object.assign(g, liveClocksToRow(g));
        if (g.moves.length < 2) { await tx`update chess_center.games set status = 'aborted', reason = 'opponent left', ended_at = now() where id = ${g.id}`; return; }
        await finishGame(tx, g, color === 'w' ? '1-0' : '0-1', 'opponent left the game');
        return;
      }
      fail('Nothing to claim yet');
    });
    return await pushGame(String(ctx.body.id));
  },

  // Cancel an open game, or abort before both sides have moved (no rating change)
  async abort(ctx) {
    const uid = needUser(ctx);
    await sql.begin(async (tx: any) => {
      const [g] = await tx`select * from chess_center.games where id = ${String(ctx.body.id)} for update`;
      if (!g) fail('Game not found', 404);
      if (g.status === 'open' && g.creator_id === uid) { await tx`delete from chess_center.games where id = ${g.id}`; return; }
      if (g.white_id !== uid && g.black_id !== uid) fail('You are not playing in this game', 403);
      if (g.status !== 'active' || g.moves.length >= 2) fail('The game can no longer be aborted');
      await tx`update chess_center.games set status = 'aborted', reason = 'aborted', ended_at = now() where id = ${g.id}`;
    });
    const game = await gameView(String(ctx.body.id));
    if (game) await broadcast([{ topic: gameTopic(game.id), event: 'update', payload: { game } }]);
    return { game };
  },

  async puzzle_result(ctx) {
    const uid = needUser(ctx);
    const p = ctx.body.puzzle || {};
    const attempt = Array.isArray(ctx.body.moves) ? ctx.body.moves.map(String).slice(0, 20) : [];
    const id = p.source === 'lichess' ? 'li_' + String(p.lichessId || '') : String(p.id || '');
    const [done] = await sql`select 1 from chess_center.puzzle_attempts where user_id = ${uid} and puzzle_id = ${id}`;
    const [me] = await sql`select puzzle_rating, puzzles_solved, puzzles_failed from chess_center.profiles where id = ${uid}`;
    if (done) return { rating: me.puzzle_rating, delta: 0, solved: me.puzzles_solved, failed: me.puzzles_failed, repeat: true };
    const puzzle = await loadPuzzle(p);
    // a claimed success must really be the solution; a failure needs no proof
    const success = !!ctx.body.success && solvedCorrectly(puzzle, attempt);
    return await sql.begin(async (tx: any) => {
      const [prof] = await tx`select * from chess_center.profiles where id = ${uid} for update`;
      const attempts = prof.puzzles_solved + prof.puzzles_failed;
      const k = attempts < 20 ? 40 : prof.puzzle_rating > 2200 ? 16 : 24;
      const delta = Math.round(k * ((success ? 1 : 0) - expected(prof.puzzle_rating, puzzle.rating)));
      const rating = Math.max(100, prof.puzzle_rating + delta);
      const ins = await tx`insert into chess_center.puzzle_attempts (user_id, puzzle_id, success, puzzle_rating, rating_after, delta)
        values (${uid}, ${puzzle.id}, ${success}, ${puzzle.rating}, ${rating}, ${delta}) on conflict do nothing returning 1`;
      if (!ins.length) return { rating: prof.puzzle_rating, delta: 0, solved: prof.puzzles_solved, failed: prof.puzzles_failed, repeat: true };
      const [u] = await tx`update chess_center.profiles set puzzle_rating = ${rating},
        puzzles_solved = puzzles_solved + ${success ? 1 : 0}, puzzles_failed = puzzles_failed + ${success ? 0 : 1}
        where id = ${uid} returning puzzles_solved, puzzles_failed`;
      return { rating, delta, success, solved: u.puzzles_solved, failed: u.puzzles_failed };
    });
  },
};

// Stores the live clocks in the row before finishing a game by resignation/draw/claim
function liveClocksToRow(g: any) {
  const c = liveClocks(g);
  return { white_ms: c.w, black_ms: c.b };
}
async function pushGame(id: string) {
  const game = await gameView(id);
  if (game) await broadcast([{ topic: gameTopic(id), event: 'update', payload: { game } }]);
  return { game };
}
async function gamesOf(uid: string, limit: number) {
  return await sql`select g.id, g.white_id, g.black_id, g.rated, g.base, g.inc, g.moves, g.result, g.reason, g.white_rating, g.black_rating,
      g.white_delta, g.black_delta, g.created_at, g.ended_at, to_jsonb(w) as white, to_jsonb(b) as black
    from chess_center.games g
    left join lateral (select username, avatar from chess_center.profiles where id = g.white_id) w on true
    left join lateral (select username, avatar from chess_center.profiles where id = g.black_id) b on true
    where g.status = 'finished' and (g.white_id = ${uid} or g.black_id = ${uid})
    order by g.ended_at desc limit ${limit}`;
}
async function activeGames(uid: string) {
  const rows = await sql`select g.id, g.status, g.base, g.inc, g.rated, g.fen, g.moves, g.white_id, g.black_id, g.private, g.invite_code, g.created_at,
      to_jsonb(w) as white, to_jsonb(b) as black
    from chess_center.games g
    left join lateral (select username, avatar, rating from chess_center.profiles where id = g.white_id) w on true
    left join lateral (select username, avatar, rating from chess_center.profiles where id = g.black_id) b on true
    where (g.white_id = ${uid} or g.black_id = ${uid}) and (g.status = 'active' or (g.status = 'open' and g.created_at > now() - interval '30 minutes'))
    order by g.created_at desc limit 20`;
  return rows.map((g: any) => ({ ...g, moves: undefined, ply: g.moves.length }));
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try {
    if (req.method !== 'POST') fail('POST only', 405);
    const body = await req.json().catch(() => ({}));
    const action = actions[String(body.action)];
    if (!action) fail('Unknown action');
    // Who is calling: a logged-in Chess Center user, or nobody (public reads only)
    let uid: string | null = null;
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (token && token.split('.').length === 3) {
      const { data } = await admin.auth.getUser(token);
      if (data?.user) uid = data.user.id;
    }
    return json(await action({ uid, body }));
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Server error' }, 500);
  }
});
