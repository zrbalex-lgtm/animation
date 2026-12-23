// Bot opponents: roster, personalities and how they pick moves.
//   Below ~1350 Elo a bot looks at Stockfish's top few moves at a shallow depth and picks one
//   with a "temperature" (weaker bots make bigger mistakes and sometimes play a random move);
//   personalities nudge which candidates they like (captures, checks, castling...).
//   From ~1350 up, Stockfish's own UCI_LimitStrength sets the strength (it accepts 1320-3190).
import { Chess } from './lib/chess.js?v=202612232019';
import { engine } from './engine.js?v=202612232019';

// Opening lines (UCI); bots follow a line that matches the game so far
const BOOK = {
  italian: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8',
  ruy: 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6',
  scotch: 'e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 d4c6 b7c6',
  kingsGambit: 'e2e4 e7e5 f2f4 e5f4 g1f3 g7g5 h2h4 g5g4 f3e5',
  evans: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 b2b4 c5b4 c2c3 b4a5 d2d4',
  sicilian: 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5',
  caro: 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6',
  french: 'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7',
  scandi: 'e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 g1f3 c8f5',
  qgd: 'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3 b8d7',
  slav: 'd2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5',
  london: 'd2d4 d7d5 c1f4 g8f6 e2e3 e7e6 g1f3 c7c5 c2c3 b8c6 b1d2',
  kid: 'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5',
  nimzo: 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5',
  english: 'c2c4 e7e5 b1c3 g8f6 g2g3 d7d5 c4d5 f6d5 f1g2 d5b6',
  dutch: 'd2d4 f7f5 g2g3 g8f6 f1g2 e7e6 g1f3 f8e7 e1g1 e8g8',
  vienna: 'e2e4 e7e5 b1c3 g8f6 f2f4 d7d5 f4e5 f6e4',
};
const BOOKS_BY_STYLE = {
  aggressive: ['kingsGambit', 'evans', 'scotch', 'sicilian', 'vienna', 'kid', 'dutch'],
  tactical: ['sicilian', 'scotch', 'italian', 'kid', 'vienna', 'scandi'],
  solid: ['caro', 'qgd', 'slav', 'london', 'italian', 'french'],
  positional: ['ruy', 'qgd', 'nimzo', 'english', 'caro', 'slav'],
  chaotic: ['scandi', 'dutch', 'kingsGambit', 'vienna'],
  casual: ['italian', 'scotch', 'london', 'scandi'],
};

//   style: aggressive | tactical | solid | positional | chaotic | casual
export const BOTS = [
  { id: 'pip', name: 'Pip', elo: 300, tier: 'Beginner', style: 'chaotic', avatar: 'wP:#3ddc97', bio: 'Just learned how the knight moves. Loves pushing pawns forward.',
    lines: { hello: 'Hi! Is the horsey the one that jumps?', win: 'I won?! Wow!', lose: 'Good game! Teach me that trick?', capture: 'Got one!', blunder: 'Oops…' } },
  { id: 'molly', name: 'Molly', elo: 450, tier: 'Beginner', style: 'casual', avatar: 'bP:#ff7ac6', bio: 'Plays for fun on Sunday afternoons. Hangs pieces, never gives up.',
    lines: { hello: 'Let\'s have a fun game!', win: 'Yay, that was fun!', lose: 'You played great!', capture: 'Thank you!', blunder: 'Hmm, was that bad?' } },
  { id: 'rusty', name: 'Rusty', elo: 600, tier: 'Easy', style: 'solid', avatar: 'wR:#f08c3a', bio: 'Back to chess after twenty years. Remembers the openings, forgets the tactics.',
    lines: { hello: 'Been a while since I played…', win: 'Still got it!', lose: 'I\'m rusty, what can I say.', capture: 'Aha.', blunder: 'In my day that worked.' } },
  { id: 'greg', name: 'Gambit Greg', elo: 750, tier: 'Easy', style: 'aggressive', avatar: 'bN:#ff5d6c', bio: 'Sacrifices first, thinks later. Loves the King\'s Gambit.',
    lines: { hello: 'Prepare for gambits!', win: 'Fortune favours the brave!', lose: 'Next time the sacrifice works.', capture: 'Material is overrated, but thanks.', blunder: 'That was a sacrifice. Probably.' } },
  { id: 'ada', name: 'Ada', elo: 900, tier: 'Intermediate', style: 'solid', avatar: 'wB:#3fb8ff', bio: 'Club newcomer. Steady, patient and hard to trick.',
    lines: { hello: 'Good luck, have fun.', win: 'Patience pays off.', lose: 'Well played, I\'ll study this.', capture: 'Thanks for that.', blunder: 'Careless of me.' } },
  { id: 'blaze', name: 'Blaze', elo: 1050, tier: 'Intermediate', style: 'aggressive', avatar: 'bQ:#ffbf47', bio: 'Always attacking the king, no matter the cost.',
    lines: { hello: 'Your king looks nervous.', win: 'Burned to the ground!', lose: 'The attack fizzled…', capture: 'Opening lines!', blunder: 'Who needs defence anyway.' } },
  { id: 'lin', name: 'Professor Lin', elo: 1200, tier: 'Advanced', style: 'positional', avatar: 'wK:#25c4c4', bio: 'Positional player who loves good bishops and weak pawns (yours).',
    lines: { hello: 'Let us begin the lesson.', win: 'Structure decides games.', lose: 'An instructive game. Well done.', capture: 'Logical.', blunder: 'A rare lapse.' } },
  { id: 'viper', name: 'Viper', elo: 1350, tier: 'Advanced', style: 'tactical', avatar: 'bB:#3ddc97', bio: 'Sets traps and waits for you to fall in.',
    lines: { hello: 'Watch your step…', win: 'Caught in the trap.', lose: 'You slipped out. Impressive.', capture: 'Snap.', blunder: 'Hssss.' } },
  { id: 'orion', name: 'Orion', elo: 1500, tier: 'Expert', style: 'tactical', avatar: 'wN:#4a63ff', bio: 'Tournament regular with a razor-sharp Sicilian.',
    lines: { hello: 'Ready when you are.', win: 'Good game.', lose: 'Strong play. Respect.', capture: 'Noted.', blunder: 'Hm.' } },
  { id: 'mira', name: 'Mira', elo: 1650, tier: 'Expert', style: 'solid', avatar: 'bR:#a3a3a3', bio: 'Calm endgame specialist. Every small edge counts.',
    lines: { hello: 'Let\'s play a long one.', win: 'The endgame never lies.', lose: 'Excellent technique.', capture: 'Fine.', blunder: 'Unusual for me.' } },
  { id: 'atlas', name: 'Atlas', elo: 1800, tier: 'Master', style: 'positional', avatar: 'wQ:#8b6cff', bio: 'Club champion. Punishes every inaccuracy.',
    lines: { hello: 'Show me what you\'ve got.', win: 'Accuracy wins.', lose: 'Very well played.', capture: 'Thank you.', blunder: '…' } },
  { id: 'kassandra', name: 'Kassandra', elo: 1950, tier: 'Master', style: 'aggressive', avatar: 'bK:#ff5d6c', bio: 'Sees the combination three moves before you do.',
    lines: { hello: 'I already know how this ends.', win: 'As foreseen.', lose: 'I did not foresee that.', capture: 'Predictable.', blunder: 'A test.' } },
  { id: 'zenith', name: 'Zenith', elo: 2200, tier: 'Grandmaster', style: 'positional', avatar: 'wK:#f5c451', bio: 'Master-level play with deep opening knowledge.',
    lines: { hello: 'Good luck.', win: 'Thank you for the game.', lose: 'Outstanding. Truly.', capture: '—', blunder: '—' } },
  { id: 'titan', name: 'Titan', elo: 2500, tier: 'Grandmaster', style: 'solid', avatar: 'bK:#f5c451', bio: 'Near-perfect technique. Every mistake is punished.',
    lines: { hello: 'Begin.', win: 'Inevitable.', lose: 'Remarkable. You beat Titan.', capture: '—', blunder: '—' } },
  { id: 'omega', name: 'Omega', elo: 2900, tier: 'Grandmaster', style: 'positional', avatar: 'bQ:#111827', bio: 'Stockfish at full strength. The final boss.',
    lines: { hello: '…', win: '1-0.', lose: 'Impossible.', capture: '—', blunder: '—' } },
];
export const TIERS = ['Beginner', 'Easy', 'Intermediate', 'Advanced', 'Expert', 'Master', 'Grandmaster'];
export const customBot = (elo) => ({ id: 'custom', name: 'Custom bot', elo, tier: 'Custom', style: 'positional', avatar: 'wN:#5b6478',
  bio: 'Pick any strength from 300 to 3000.', lines: { hello: 'Let\'s play.', win: 'Good game.', lose: 'Well played.', capture: '', blunder: '' } });
export const botById = (id, elo) => id === 'custom' ? customBot(elo || 1200) : BOTS.find((b) => b.id === id);

// Strength knobs for the weaker (self-weakened) bots, interpolated by Elo
const KNOTS = [
  { elo: 300, depth: 1, mpv: 12, temp: 520, random: 0.34 },
  { elo: 600, depth: 2, mpv: 10, temp: 270, random: 0.17 },
  { elo: 900, depth: 4, mpv: 8, temp: 140, random: 0.08 },
  { elo: 1200, depth: 6, mpv: 6, temp: 65, random: 0.035 },
  { elo: 1350, depth: 8, mpv: 5, temp: 40, random: 0.015 },
];
function knobs(elo) {
  if (elo <= KNOTS[0].elo) return KNOTS[0];
  for (let i = 1; i < KNOTS.length; i++) {
    const a = KNOTS[i - 1], b = KNOTS[i];
    if (elo <= b.elo) {
      const t = (elo - a.elo) / (b.elo - a.elo);
      return { depth: Math.round(a.depth + (b.depth - a.depth) * t), mpv: Math.round(a.mpv + (b.mpv - a.mpv) * t),
        temp: a.temp + (b.temp - a.temp) * t, random: a.random + (b.random - a.random) * t };
    }
  }
  return KNOTS[KNOTS.length - 1];
}

// Book move for a bot (or null), following lines that match the moves played so far
export function bookMove(bot, history) {
  const ply = history.length;
  const maxPly = bot.elo < 600 ? 2 : bot.elo < 1000 ? 6 : bot.elo < 1600 ? 10 : 14;
  if (ply >= maxPly) return null;
  const names = BOOKS_BY_STYLE[bot.style] || Object.keys(BOOK);
  const played = history.join(' ');
  const options = [];
  for (const n of [...names, ...Object.keys(BOOK)]) {
    const line = BOOK[n].split(' ');
    if (line.length <= ply || line.slice(0, ply).join(' ') !== played) continue;
    options.push({ move: line[ply], fav: names.includes(n) });
  }
  if (!options.length) return null;
  const fav = options.filter((o) => o.fav);
  const pool = fav.length && Math.random() < 0.8 ? fav : options;
  return pool[Math.floor(Math.random() * pool.length)].move;
}

// Style preferences in centipawns for a candidate move
function styleBonus(style, mv, chess) {
  let b = 0;
  const check = mv.san.includes('+');
  switch (style) {
    case 'aggressive':
      if (mv.captured) b += 35;
      if (check) b += 55;
      if (mv.piece === 'p' && ['4', '5'].includes(mv.to[1])) b += 10;
      break;
    case 'tactical':
      if (check) b += 35;
      if (mv.captured) b += 25;
      break;
    case 'solid':
      if (mv.flags.includes('k') || mv.flags.includes('q')) b += 45;
      if (mv.piece === 'q' && chess.history().length < 16) b -= 35;
      break;
    case 'positional':
      if ((mv.piece === 'n' || mv.piece === 'b') && (mv.from[1] === '1' || mv.from[1] === '8')) b += 20;
      if (mv.flags.includes('k') || mv.flags.includes('q')) b += 30;
      break;
    case 'chaotic':
      if (mv.piece === 'p') b += 25;
      break;
    case 'casual':
      if (mv.captured) b += 20;
      break;
  }
  return b;
}

// How long the bot "thinks" (ms) before moving; uses the clock when there is one
export function thinkTime(bot, chess, clockMs) {
  const n = chess.moves().length;
  if (n === 1) return 300 + Math.random() * 300;
  const base = bot.elo < 800 ? 700 : bot.elo < 1600 ? 1000 : 1300;
  let t = base * (0.5 + Math.random()) * (0.6 + Math.min(n, 40) / 40);
  if (chess.history().length < 10) t *= 0.55; // openings go fast
  if (clockMs) t = Math.min(t, clockMs / 35);
  return Math.max(250, t);
}

// Picks the bot's move (UCI string) for the current position
export async function botMove(bot, chess, { clockMs = null } = {}) {
  const history = chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion || ''));
  const book = bookMove(bot, history);
  if (book) {
    const legal = chess.moves({ verbose: true }).find((m) => m.from + m.to + (m.promotion || '') === book);
    if (legal) return book;
  }
  const fen = chess.fen();
  if (bot.elo >= 1350) {
    // Engine-limited strength; a short think, longer for stronger bots
    let movetime = bot.elo >= 2600 ? 1200 : bot.elo >= 2000 ? 700 : 400;
    if (clockMs) movetime = Math.min(movetime, Math.max(80, clockMs / 40));
    const r = await engine.analyse({ fen, movetime, elo: bot.elo >= 2850 ? null : bot.elo });
    return r.best;
  }
  const k = knobs(bot.elo);
  const legal = chess.moves({ verbose: true });
  // A beginner sometimes just plays something
  if (Math.random() < k.random) {
    const mv = legal[Math.floor(Math.random() * legal.length)];
    return mv.from + mv.to + (mv.promotion || '');
  }
  const r = await engine.analyse({ fen, depth: k.depth, multipv: Math.min(k.mpv, legal.length) });
  if (!r.lines.length) return r.best;
  const temp = k.temp * (bot.style === 'chaotic' ? 1.5 : 1);
  const cands = r.lines.map((l) => {
    const mv = legal.find((m) => m.from + m.to + (m.promotion || '') === l.move);
    const clamped = Math.max(-1500, Math.min(1500, l.score));
    return { uci: l.move, s: clamped + (mv ? styleBonus(bot.style, mv, chess) : 0) };
  });
  const top = Math.max(...cands.map((c) => c.s));
  const weights = cands.map((c) => Math.exp((c.s - top) / temp));
  let x = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < cands.length; i++) {
    x -= weights[i];
    if (x <= 0) return cands[i].uci;
  }
  return cands[0].uci;
}

// Should the bot accept a draw offer? (eval from the bot's point of view, in centipawns)
export const botAcceptsDraw = (bot, evalCp, ply) => ply >= 30 && evalCp < (bot.style === 'aggressive' ? -80 : 40);
// Strong bots resign hopeless positions; beginners play on
export const botResigns = (bot, evalCp, badStreak) => bot.elo >= 1000 && evalCp < -900 && badStreak >= 3;

export function uciToMove(chess, uci) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
}
export { Chess };
