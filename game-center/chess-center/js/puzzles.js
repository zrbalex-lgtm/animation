// Puzzle sources and rating.
//   Lichess puzzle API (public, unlimited, every puzzle verified by Lichess) when reachable,
//   and a bundled set generated and checked with Stockfish as an offline fallback.
//   Common format: { id, source, fen (before the opponent's move), moves: [opponent move,
//   ...solution], rating, themes, url }
import { Chess } from './lib/chess.js?v=202612232019';
import { puzzleLocal } from './store.js?v=202612232019';
import { expected } from './elo.js?v=202612232019';

let bundled = null;
async function loadBundled() {
  if (!bundled) {
    try { bundled = await (await fetch('data/puzzles.json')).json(); } catch { bundled = []; }
  }
  return bundled;
}

function fromLichess(data) {
  const c = new Chess();
  c.loadPgn(data.game.pgn);
  const hist = c.history({ verbose: true });
  const ply = data.puzzle.initialPly;
  const b = new Chess();
  for (let i = 0; i < ply; i++) b.move(hist[i].san);
  const opp = hist[ply];
  return {
    id: 'li_' + data.puzzle.id,
    source: 'lichess',
    lichessId: data.puzzle.id,
    fen: b.fen(),
    moves: [opp.from + opp.to + (opp.promotion || ''), ...data.puzzle.solution],
    rating: data.puzzle.rating,
    themes: data.puzzle.themes || [],
    url: 'https://lichess.org/training/' + data.puzzle.id,
  };
}
async function lichess(path) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const res = await fetch('https://lichess.org/api/puzzle/' + path, { headers: { Accept: 'application/json' }, signal: ctrl.signal });
    if (!res.ok) throw new Error('lichess ' + res.status);
    return fromLichess(await res.json());
  } finally {
    clearTimeout(t);
  }
}
const difficultyFor = (rating) => {
  const d = rating - 1500;
  return d < -500 ? 'easiest' : d < -200 ? 'easier' : d > 500 ? 'hardest' : d > 200 ? 'harder' : 'normal';
};

// Next puzzle for a rating (and optional theme)
export async function nextPuzzle(rating, theme = null) {
  try {
    const q = new URLSearchParams({ difficulty: difficultyFor(rating) });
    if (theme) q.set('angle', theme);
    const p = await lichess('next?' + q);
    if (!puzzleLocal.seen.includes(p.id)) return p;
    return await lichess('next?' + q);
  } catch {
    return localPuzzle(rating, theme);
  }
}
export async function dailyPuzzle() {
  try { return await lichess('daily'); } catch {
    const all = await loadBundled();
    const day = Math.floor(Date.now() / 86400000);
    return all.length ? { ...all[day % all.length], daily: true } : null;
  }
}
// From the bundled set: unseen, close to the rating, matching the theme
export async function localPuzzle(rating, theme = null) {
  const all = await loadBundled();
  let pool = all.filter((p) => !theme || p.themes.includes(theme));
  if (!pool.length) pool = all;
  const unseen = pool.filter((p) => !puzzleLocal.seen.includes(p.id));
  if (unseen.length) pool = unseen;
  const target = rating + (Math.random() - 0.5) * 200;
  pool = pool.slice().sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target)).slice(0, 8);
  return pool[Math.floor(Math.random() * pool.length)] || null;
}
export async function puzzleById(id) {
  if (id.startsWith('li_')) {
    try { return await lichess(id.slice(3)); } catch { return null; }
  }
  return (await loadBundled()).find((p) => p.id === id) || null;
}

// Puzzle Elo (same formula as the server)
export function puzzleRate(rating, puzzleRating, success, attempts) {
  const k = attempts < 20 ? 40 : rating > 2200 ? 16 : 24;
  const delta = Math.round(k * ((success ? 1 : 0) - expected(rating, puzzleRating)));
  return { rating: Math.max(100, rating + delta), delta };
}

// Tactical themes we offer as filters (Lichess theme keys)
export const THEMES = {
  fork: 'Fork', pin: 'Pin', skewer: 'Skewer', discoveredAttack: 'Discovered attack', sacrifice: 'Sacrifice',
  mateIn1: 'Mate in 1', mateIn2: 'Mate in 2', mateIn3: 'Mate in 3', backRankMate: 'Back-rank mate',
  hangingPiece: 'Hanging piece', promotion: 'Promotion', deflection: 'Deflection', attraction: 'Attraction',
  endgame: 'Endgame', short: 'Short', long: 'Long',
};
const EXPLAIN = {
  fork: 'a fork — one piece attacks two targets at once, and only one can be saved',
  pin: 'a pin — the attacked piece can\'t move without exposing something more valuable behind it',
  skewer: 'a skewer — a valuable piece is attacked and must move, uncovering the piece behind it',
  discoveredAttack: 'a discovered attack — moving one piece opens a line for another to attack',
  discoveredCheck: 'a discovered check — a piece moves away and reveals a check from another',
  sacrifice: 'a sacrifice — giving up material to get something bigger back',
  backRankMate: 'a back-rank mate — the king is trapped behind its own pawns',
  smotheredMate: 'a smothered mate — a knight mates a king boxed in by its own pieces',
  hangingPiece: 'a hanging piece — an undefended piece was left to be taken',
  promotion: 'pawn promotion — pushing a pawn through to become a queen',
  deflection: 'a deflection — a defender is lured away from its duty',
  attraction: 'an attraction — the enemy king or piece is drawn onto a fatal square',
  capturingDefender: 'removing the defender — taking the piece that guards the target',
  trappedPiece: 'a trapped piece — the piece has no safe square left',
  doubleCheck: 'a double check — two pieces give check at once, so only the king can move',
  quietMove: 'a quiet move — no check or capture, but it sets up an unstoppable threat',
  zugzwang: 'zugzwang — the opponent would love to pass, but every move makes things worse',
  interference: 'an interference — a piece cuts the line between two enemy pieces',
  intermezzo: 'an in-between move — a forcing move inserted before the expected recapture',
  xRayAttack: 'an x-ray attack — a piece attacks through another piece along a line',
  clearance: 'a clearance — a piece gets out of the way to open a square or line',
  exposedKing: 'an exposed king — the king lacks shelter and can be attacked directly',
  kingsideAttack: 'a kingside attack', queensideAttack: 'a queenside attack',
};
// A short explanation of a puzzle's idea from its themes and solution
export function explain(p) {
  const c = new Chess(p.fen);
  const sans = p.moves.map((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san);
  const key = sans[1];
  const ideas = p.themes.filter((t) => EXPLAIN[t]).map((t) => EXPLAIN[t]);
  const mate = p.themes.find((t) => /^mateIn\d$/.test(t));
  let text = `The key move was ${key}.`;
  if (ideas.length) text += ` The idea is ${ideas[0]}.`;
  if (mate) text += ` It forces checkmate in ${mate.slice(6)}.`;
  else if (p.themes.includes('crushing') || p.themes.includes('advantage')) text += ' It wins material.';
  const line = [];
  for (let i = 1; i < sans.length; i++) line.push(sans[i]);
  return { text, line: line.join(' ') };
}
