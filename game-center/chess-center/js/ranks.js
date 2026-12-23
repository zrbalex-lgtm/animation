// Ranks earned by rating. Every rating (bots, puzzles, online) uses the same ladder:
// each rank spans 300 points in three divisions (III -> II -> I); Pawn (0-599) has two
// divisions of 300, and Grandmaster (2400+) is the top.
import { h, toast } from './ui.js?v=202612232019';
import { sounds } from './sound.js?v=202612232019';

export const RANKS = [
  { name: 'Pawn', min: 0, piece: 'P', color: '#9aa3b2' },
  { name: 'Knight', min: 600, piece: 'N', color: '#c98a4b' },
  { name: 'Bishop', min: 900, piece: 'B', color: '#b9c4d4' },
  { name: 'Rook', min: 1200, piece: 'R', color: '#f2c94c' },
  { name: 'Queen', min: 1500, piece: 'Q', color: '#3ddc97' },
  { name: 'King', min: 1800, piece: 'K', color: '#3fb8ff' },
  { name: 'Master', min: 2100, piece: 'Q', color: '#b07bff', crown: true },
  { name: 'Grandmaster', min: 2400, piece: 'K', color: '#ff5d6c', crown: true },
];
const DIVS = ['III', 'II', 'I'];

// Rank of a rating: name, division, color, progress to the next step
export function rankOf(rating) {
  const r = Math.max(0, Math.round(rating || 0));
  let i = RANKS.length - 1;
  while (i > 0 && r < RANKS[i].min) i--;
  const rank = RANKS[i];
  const top = i === RANKS.length - 1;
  // Pawn spans 0-599 in two halves of 300; the others in steps of 100
  const span = i === 0 ? 300 : 100;
  const divIndex = top ? null : Math.min(2, Math.floor((r - (i === 0 ? 0 : rank.min)) / span) + (i === 0 ? 1 : 0));
  const div = top ? '' : DIVS[divIndex];
  const stepMin = top ? rank.min : (i === 0 ? (divIndex - 1) * 300 : rank.min + divIndex * 100);
  const stepMax = top ? null : stepMin + span;
  const nextName = top ? null : divIndex === 2 ? `${RANKS[i + 1].name}${i + 1 === RANKS.length - 1 ? '' : ' III'}` : `${rank.name} ${DIVS[divIndex + 1]}`;
  return {
    index: i, step: i * 3 + (divIndex ?? 2), name: rank.name, div, full: div ? `${rank.name} ${div}` : rank.name,
    color: rank.color, piece: rank.piece, crown: !!rank.crown,
    stepMin, stepMax, next: nextName, toNext: stepMax ? stepMax - r : 0,
    progress: stepMax ? (r - stepMin) / (stepMax - stepMin) : 1,
  };
}

// Small badge: colored shield with the rank's piece (+ label)
export function rankBadge(rating, { label = true, size = '' } = {}) {
  const k = rankOf(rating);
  const piece = h('span.rank-ic' + (k.crown ? '.crown' : ''), { style: { background: k.color }, title: k.full },
    h('img', { src: `pieces/cburnett/w${k.piece}.svg`, alt: '' }));
  return h('span.rank-badge' + (size ? '.' + size : ''), { style: { '--rank': k.color } }, piece, label ? h('span', k.full) : null);
}

// A card row: badge, rating and a progress bar to the next division
export function rankProgress(title, rating) {
  const k = rankOf(rating);
  return h('div.rank-row',
    rankBadge(rating, { label: false, size: 'lg' }),
    h('div.grow',
      h('div.row', { style: { justifyContent: 'space-between' } }, h('div', h('div.tag', title), h('b', k.full)), h('b.rank-num', Math.round(rating))),
      h('div.rank-bar', h('i', { style: { width: Math.round(k.progress * 100) + '%', background: k.color } })),
      h('div.faint', { style: { fontSize: '12px', marginTop: '4px' } }, k.next ? `${k.toNext} points to ${k.next}` : 'Highest rank reached!')));
}

// Celebrates when a rating change crossed into a higher rank/division
export function checkRankUp(before, after, what) {
  const a = rankOf(before), b = rankOf(after);
  if (b.step > a.step) {
    sounds.win();
    toast(`Rank up: ${b.full}!`, `Your ${what} rank went up from ${a.full}.`, 'good', 7000);
    return b;
  }
  if (b.step < a.step) toast(`Rank down: ${b.full}`, `Your ${what} rank dropped from ${a.full}. Win it back!`, 'warn', 5000);
  return null;
}

// Full ladder (used in a modal)
export function rankLadder(ratings) {
  const rows = [];
  for (let i = 0; i < RANKS.length; i++) {
    const R = RANKS[i];
    const next = RANKS[i + 1];
    const mine = Object.entries(ratings).filter(([, r]) => rankOf(r).index === i).map(([k]) => k);
    rows.push(h('div.ladder-row' + (mine.length ? '.mine' : ''),
      rankBadge(R.min + (i === 0 ? 300 : 0), { label: false }),
      h('div.grow', h('b', R.name), h('div.faint', next ? `${R.min}–${next.min - 1} · divisions ${i === 0 ? 'II, I' : 'III, II, I'}` : `${R.min}+`)),
      mine.length ? h('span.pill.accent', 'You: ' + mine.join(', ')) : null));
  }
  return h('div.ladder', rows.reverse());
}
