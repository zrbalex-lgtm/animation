// Full-game analysis with Stockfish: an evaluation of every position, a grade for every
// move (based on how much winning chance it gave away), the better move, accuracy per side
// and the key moments where the game turned.
import { Chess } from './lib/chess.js?v=202612232019';
import { engine } from './engine.js?v=202612232019';

export const GRADES = {
  great: { phrase: 'a great move', label: 'Great move', sym: '!!', color: '#26c2a3', note: 'The only good move — well found!' },
  best: { phrase: 'the best move', label: 'Best move', sym: '★', color: '#3ddc97', note: 'Exactly what the engine plays.' },
  excellent: { phrase: 'an excellent move', label: 'Excellent', sym: '!', color: '#7bd88f', note: 'Almost as good as the best move.' },
  good: { phrase: 'a good move', label: 'Good', sym: '', color: '#9aa3b2', note: 'A solid move.' },
  book: { phrase: 'a book move', label: 'Book', sym: '', color: '#b08a6b', note: 'A normal opening move.' },
  inaccuracy: { phrase: 'an inaccuracy', label: 'Inaccuracy', sym: '?!', color: '#f2c94c', note: 'Not a disaster, but there was something better.' },
  mistake: { phrase: 'a mistake', label: 'Mistake', sym: '?', color: '#ff9f43', note: 'This gave away a big part of the advantage.' },
  blunder: { phrase: 'a blunder', label: 'Blunder', sym: '??', color: '#ff5d6c', note: 'This changed the outcome of the game.' },
};
export const GRADE_ORDER = ['great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'blunder'];

// Winning chance (0-100) for White from a White-side score in centipawns (Lichess formula)
export const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-2000, Math.min(2000, cp)))) - 1);
const moveAccuracy = (loss) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
const MATE = 10000;

// Human text for a White-side score
export function evalText(cp, mate) {
  if (mate !== null && mate !== undefined) return mate === 0 ? 'Checkmate' : `M${Math.abs(mate)}`;
  return (cp > 0 ? '+' : cp < 0 ? '−' : '') + (Math.abs(cp) / 100).toFixed(1);
}
export function whoIsWinning(cp, mate) {
  if (mate !== null && mate !== undefined) {
    if (mate === 0) return cp > 0 ? 'White has won' : 'Black has won';
    return `${mate > 0 ? 'White' : 'Black'} has mate in ${Math.abs(mate)}`;
  }
  const side = cp > 0 ? 'White' : 'Black', a = Math.abs(cp);
  if (a < 50) return 'The position is equal';
  if (a < 150) return `${side} is slightly better`;
  if (a < 300) return `${side} is better`;
  if (a < 700) return `${side} is winning`;
  return `${side} is completely winning`;
}

const toUci = (m) => m.from + m.to + (m.promotion || '');
function sanLine(fen, ucis, n = 6) {
  const c = new Chess(fen);
  const out = [];
  for (const u of (ucis || []).slice(0, n)) {
    try {
      const n = c.moveNumber();
      const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
      const num = mv.color === 'w' ? `${n}. ` : (out.length ? '' : `${n}… `);
      out.push(num + mv.san);
    } catch { break; }
  }
  return out.join(' ');
}

// Evaluates one position; returns White-side { cp, mate, best, pv, second } (second = 2nd line's White cp)
async function evalPosition(fen, depth) {
  const c = new Chess(fen);
  const turn = c.turn();
  if (c.isCheckmate()) return { cp: turn === 'w' ? -MATE : MATE, mate: 0, best: null, pv: [] };
  if (c.isDraw() || c.isStalemate()) return { cp: 0, mate: null, best: null, pv: [] };
  const r = await engine.analyse({ fen, depth, multipv: 2 });
  const sign = turn === 'w' ? 1 : -1;
  const l1 = r.lines[0], l2 = r.lines[1];
  if (!l1) return { cp: 0, mate: null, best: r.best, pv: [] };
  return {
    cp: sign * l1.score,
    mate: l1.mate !== null && l1.mate !== undefined ? sign * l1.mate : null,
    best: l1.move || r.best,
    pv: l1.pv,
    second: l2 ? sign * l2.score : null,
  };
}

// Analyses a whole game. onProgress(done, total) is called after each position.
export async function analyseGame(startFen, ucis, { depth = 12, onProgress, cancelled = () => false } = {}) {
  await engine.ready();
  const fens = [startFen];
  const c = new Chess(startFen);
  const played = [];
  for (const u of ucis) {
    const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    played.push(mv);
    fens.push(c.fen());
  }
  const evals = [];
  for (let i = 0; i < fens.length; i++) {
    if (cancelled()) return null;
    evals.push(await evalPosition(fens[i], depth));
    onProgress && onProgress(i + 1, fens.length);
  }
  const moves = played.map((mv, i) => {
    const before = evals[i], after = evals[i + 1];
    const sign = mv.color === 'w' ? 1 : -1;
    // winning chances from the mover's point of view
    const wBefore = sign === 1 ? winPct(before.cp) : 100 - winPct(before.cp);
    const wAfter = sign === 1 ? winPct(after.cp) : 100 - winPct(after.cp);
    const wSecond = before.second === null || before.second === undefined ? null : (sign === 1 ? winPct(before.second) : 100 - winPct(before.second));
    const loss = Math.max(0, wBefore - wAfter);
    const uci = toUci(mv);
    const isBest = before.best && uci === before.best;
    let grade;
    if (loss >= 30) grade = 'blunder';
    else if (loss >= 20) grade = 'mistake';
    else if (loss >= 10) grade = 'inaccuracy';
    else if (isBest && wSecond !== null && wBefore - wSecond >= 15 && wAfter > 35) grade = 'great';
    else if (isBest) grade = 'best';
    else if (i < 10 && loss < 4) grade = 'book';
    else if (loss < 2) grade = 'excellent';
    else grade = 'good';
    // a move that delivers mate is always the best
    if (after.mate === 0) grade = 'best';
    const bestSan = before.best ? sanLine(fens[i], [before.best], 1).replace(/^\d+(\.|…) ?/, '') : null;
    return {
      ply: i + 1, color: mv.color, san: mv.san, uci, grade, loss: Math.round(loss * 10) / 10,
      accuracy: moveAccuracy(loss),
      before: { cp: before.cp, mate: before.mate }, after: { cp: after.cp, mate: after.mate },
      best: isBest ? null : before.best, bestSan: isBest ? null : bestSan,
      bestLine: sanLine(fens[i], before.pv, 6),
      reply: after.best && !isBest ? sanLine(fens[i + 1], after.pv, 4) : null,
    };
  });
  // accuracy and grade counts per side
  const sides = { w: { acc: 0, n: 0, counts: {} }, b: { acc: 0, n: 0, counts: {} } };
  for (const m of moves) {
    const s = sides[m.color];
    s.acc += m.accuracy;
    s.n++;
    s.counts[m.grade] = (s.counts[m.grade] || 0) + 1;
  }
  for (const s of Object.values(sides)) s.accuracy = s.n ? Math.round(s.acc / s.n) : null;
  return { depth, evals: evals.map((e) => ({ cp: e.cp, mate: e.mate })), moves, sides, moments: keyMoments(moves) };
}

// The moves where the game turned: big mistakes and the moments the advantage changed hands
function keyMoments(moves) {
  const state = (cp) => (cp >= 150 ? 'w' : cp <= -150 ? 'b' : '=');
  const out = [];
  for (const m of moves) {
    const s0 = state(m.before.cp), s1 = state(m.after.cp);
    const who = m.color === 'w' ? 'White' : 'Black';
    const num = `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '…'} ${m.san}${GRADES[m.grade].sym}`;
    let text = null;
    if (s0 !== s1) {
      if (s1 === '=') text = `${who} ${s0 === m.color ? 'let the advantage slip' : 'fought back to equality'}`;
      else if (s1 === m.color) text = `${who} took over the game`;
      else text = `${who} ${s0 === m.color ? 'threw away the advantage' : 'gave the opponent the advantage'}`;
    } else if (m.grade === 'blunder' || m.grade === 'mistake') {
      text = `${who} ${m.grade === 'blunder' ? 'blundered' : 'made a mistake'}`;
    } else if (m.grade === 'great') {
      text = `${who} found the only good move`;
    }
    if (text) out.push({ ply: m.ply, num, text, grade: m.grade, from: evalText(m.before.cp, m.before.mate), to: evalText(m.after.cp, m.after.mate), better: m.bestSan });
  }
  return out;
}

// Small cache in localStorage so a game is analysed only once
const CACHE = 'chess-center:analysis';
export function cachedAnalysis(key) {
  try { return JSON.parse(localStorage.getItem(CACHE) || '{}')[key] || null; } catch { return null; }
}
export function saveAnalysis(key, data) {
  try {
    const all = JSON.parse(localStorage.getItem(CACHE) || '{}');
    all[key] = { ...data, t: Date.now() };
    // keep the 25 most recent
    const keys = Object.keys(all).sort((a, b) => all[b].t - all[a].t);
    for (const k of keys.slice(25)) delete all[k];
    localStorage.setItem(CACHE, JSON.stringify(all));
  } catch { /* storage full: skip caching */ }
}
