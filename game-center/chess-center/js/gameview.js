// Pieces shared by the game screens: player bars with clocks and captured material, the
// move list with navigation, and helpers to replay a game to any move.
import { h, icon, avatarEl, fmtClock, pieceUrl } from './ui.js?v=202612232019';
import { Chess } from './lib/chess.js?v=202612232019';

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const START = { p: 8, n: 2, b: 2, r: 2, q: 1 };

// Captured pieces and material lead for one side, from a FEN
export function materialInfo(fen) {
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of fen.split(' ')[0]) {
    if (!/[pnbrqPNBRQ]/.test(ch)) continue;
    const c = ch === ch.toUpperCase() ? 'w' : 'b';
    count[c][ch.toLowerCase()]++;
  }
  const score = (c) => Object.entries(count[c]).reduce((s, [t, n]) => s + n * VALUES[t], 0);
  // pieces of the opponent that are gone = captured by this side
  const captured = (c) => {
    const opp = c === 'w' ? 'b' : 'w';
    const list = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) for (let i = 0; i < Math.max(0, START[t] - count[opp][t]); i++) list.push(opp + t.toUpperCase());
    return list;
  };
  return { w: { captured: captured('w'), lead: score('w') - score('b') }, b: { captured: captured('b'), lead: score('b') - score('w') } };
}

// A player bar: avatar, name, rating, captured pieces and an optional clock
export function playerBar() {
  const av = h('div');
  const name = h('div.name');
  const rating = h('span.rating');
  const captured = h('div.captured');
  const clock = h('div.clock.hidden');
  const extra = h('span');
  const el = h('div.player-bar', av, h('div', h('div.row', name, rating, extra), captured), clock);
  return {
    el,
    set({ avatar, username, ratingText, badge }) {
      av.replaceChildren(avatarEl(avatar, 'sm'));
      name.replaceChildren(username, badge ? h('span.pill', badge) : '');
      rating.textContent = ratingText || '';
    },
    material(info) {
      captured.replaceChildren(...info.captured.map((c) => h('img', { src: pieceUrl(c), alt: '' })), info.lead > 0 ? h('em', '+' + info.lead) : '');
    },
    clock(ms, active, show = true) {
      clock.classList.toggle('hidden', !show);
      if (!show) return;
      clock.textContent = fmtClock(ms);
      clock.classList.toggle('active', active);
      clock.classList.toggle('low', ms < 20000);
    },
    extra(node) { extra.replaceChildren(node || ''); },
  };
}

// Move list (SAN) with click-to-jump; onJump(ply) where ply 0 = start position
export function moveList(onJump) {
  const el = h('div.moves');
  let cur = -1;
  const api = {
    el,
    // grades (optional): per move { sym, color } from the game analysis
    render(sans, current = sans.length, grades = null) {
      el.innerHTML = '';
      for (let i = 0; i < sans.length; i += 2) {
        el.append(h('div.n', i / 2 + 1 + '.'));
        for (const j of [i, i + 1]) {
          if (j >= sans.length) { el.append(h('div')); continue; }
          const gr = grades && grades[j];
          el.append(h('div.m' + (j + 1 === current ? '.cur' : ''), { onclick: () => onJump(j + 1), style: gr && gr.sym ? { color: gr.color } : null },
            sans[j], gr && gr.sym ? h('sup.gsym', gr.sym) : null));
        }
      }
      cur = current;
      const c = el.querySelector('.cur');
      if (c) c.scrollIntoView({ block: 'nearest' });
      else el.scrollTop = el.scrollHeight;
    },
    get current() { return cur; },
  };
  return api;
}

export function navButtons(onNav) {
  return h('div.nav-btns',
    h('button.btn.sm', { onclick: () => onNav('first'), title: 'Start' }, icon('first')),
    h('button.btn.sm', { onclick: () => onNav('prev'), title: 'Previous (←)' }, icon('chev-l')),
    h('button.btn.sm', { onclick: () => onNav('next'), title: 'Next (→)' }, icon('chev-r')),
    h('button.btn.sm', { onclick: () => onNav('last'), title: 'Latest' }, icon('last')));
}

// Position after `ply` moves of a UCI list, with the last move and check square
export function positionAt(startFen, ucis, ply) {
  const c = new Chess(startFen);
  let last = null;
  for (let i = 0; i < ply && i < ucis.length; i++) {
    const u = ucis[i];
    const mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    last = [mv.from, mv.to];
  }
  return { fen: c.fen(), last, check: c.inCheck() ? kingSquare(c, c.turn()) : null, chess: c };
}
export function kingSquare(chess, color) {
  for (const row of chess.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}
export function sansFromUci(startFen, ucis) {
  const c = new Chess(startFen);
  return ucis.map((u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san);
}
// A queued premove becomes a real move only if it is legal when your turn comes
export function premoveLegal(chess, pm) {
  if (!pm) return null;
  return chess.moves({ verbose: true }).find((m) => m.from === pm.from && m.to === pm.to && (!m.promotion || m.promotion === (pm.promo || 'q'))) || null;
}
// Legal destinations of a square (for the board's move dots)
export function destsOf(chess, square) {
  return chess.moves({ square, verbose: true }).map((m) => m.to);
}
// Keyboard arrows for move navigation; returns an unbind function
export function bindArrows(onNav) {
  const k = (e) => {
    if (e.target.closest('input, textarea, select')) return;
    if (e.key === 'ArrowLeft') onNav('prev');
    else if (e.key === 'ArrowRight') onNav('next');
    else if (e.key === 'ArrowUp') onNav('first');
    else if (e.key === 'ArrowDown') onNav('last');
  };
  document.addEventListener('keydown', k);
  return () => document.removeEventListener('keydown', k);
}

// Game over description from chess.js
export function gameOverReason(chess) {
  if (chess.isCheckmate()) return { result: chess.turn() === 'w' ? '0-1' : '1-0', reason: 'checkmate' };
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'insufficient material' };
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'threefold repetition' };
  if (chess.isDraw()) return { result: '1/2-1/2', reason: '50-move rule' };
  return null;
}
// Can this side still mate? (for flag-fall: a timeout against bare material is a draw)
export function hasMatingMaterial(chess, color) {
  let minors = 0;
  for (const row of chess.board()) for (const p of row) {
    if (!p || p.color !== color) continue;
    if (p.type === 'p' || p.type === 'r' || p.type === 'q') return true;
    if (p.type === 'n' || p.type === 'b') minors++;
  }
  return minors >= 2;
}
export function buildPgn({ white, black, result, date, event = 'Chess Center', sans, startFen }) {
  const tags = [`[Event "${event}"]`, `[Site "Chess Center"]`, `[Date "${(date || new Date().toISOString()).slice(0, 10).replace(/-/g, '.')}"]`,
    `[White "${white}"]`, `[Black "${black}"]`, `[Result "${result || '*'}"]`];
  if (startFen && startFen !== new Chess().fen()) tags.push(`[FEN "${startFen}"]`, '[SetUp "1"]');
  let moves = '';
  sans.forEach((s, i) => { moves += (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + s + ' '; });
  return tags.join('\n') + '\n\n' + moves + (result || '*');
}
