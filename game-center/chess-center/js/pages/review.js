// Game review: replay a finished bot or online game, with optional engine evaluation
import { h, icon, avatarEl, loading, copyText, toast } from '../ui.js';
import { Board } from '../board.js';
import { Chess } from '../lib/chess.js';
import { botGames } from '../store.js';
import { engine } from '../engine.js';
import { online } from '../online.js';
import { moveList, navButtons, positionAt, bindArrows, sansFromUci, buildPgn } from '../gameview.js';

export async function render(root, [src, id]) {
  let game = null;
  if (src === 'bot') {
    const g = botGames.find((x) => x.id === id);
    if (g) {
      const me = { username: 'You', avatar: 'wP:#8b6cff', rating: g.ratingAfter };
      const bot = { username: g.bot.name, avatar: g.bot.avatar, rating: g.bot.elo };
      game = { white: g.color === 'w' ? me : bot, black: g.color === 'w' ? bot : me, moves: g.moves, result: g.result, reason: g.reason, orientation: g.color };
    }
  } else {
    root.append(loading());
    try {
      const r = await online.call('game', { id });
      const g = r.game;
      game = { white: { ...g.white, rating: g.white_rating }, black: { ...g.black, rating: g.black_rating }, moves: g.moves, result: g.result, reason: g.reason,
        orientation: online.user && g.black_id === online.user.id ? 'b' : 'w' };
    } catch (e) {
      root.innerHTML = '';
      root.append(h('div.card.empty', e.message));
      return;
    }
    root.innerHTML = '';
  }
  if (!game) { root.append(h('div.card.empty', 'Game not found.')); return; }

  const start = new Chess().fen();
  const sans = sansFromUci(start, game.moves);
  let ply = game.moves.length;
  let analyse = false;
  let token = 0;
  const boardHost = h('div');
  const bar = (p) => h('div.player-bar', avatarEl(p.avatar, 'sm'), h('div', h('div.row', h('div.name', p.username), h('span.rating', p.rating ?? ''))));
  const topBar = h('div'), bottomBar = h('div');
  const evalBox = h('div.faint');
  const moves = moveList((p) => go(p));
  const resultText = game.result === '1/2-1/2' ? '½–½' : game.result === '1-0' ? '1–0' : game.result === '0-1' ? '0–1' : '*';
  const pgn = buildPgn({ white: game.white.username, black: game.black.username, result: game.result, sans });
  root.append(h('div.game', h('div.game-board-col', topBar, boardHost, bottomBar),
    h('div.side-panel',
      h('div.card', h('div.card-head', h('h3', 'Review'), h('b', resultText)), h('div.muted', game.reason || '')),
      h('div.card', moves.el, h('div', { style: { marginTop: '10px' } }, navButtons(nav))),
      h('div.card',
        h('div.toggle-row', h('div', h('b', 'Engine evaluation'), h('div.faint', 'Stockfish analysis of each position')),
          h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { analyse = e.target.checked; go(ply); } }), h('i'))),
        evalBox,
        h('div.row.wrap', { style: { marginTop: '10px' } },
          h('button.btn.sm', { onclick: () => { board.flip(); drawBars(); } }, icon('flip'), 'Flip'),
          h('button.btn.sm', { onclick: () => { copyText(pgn); toast('PGN copied', '', 'good'); } }, 'Copy PGN'),
          h('a.btn.sm.ghost', { href: '#/history' }, 'Back'))))));
  const board = new Board(boardHost, { orientation: game.orientation, movable: null, dests: () => [] });
  function drawBars() {
    const top = board.orientation === 'w' ? game.black : game.white;
    const bottom = board.orientation === 'w' ? game.white : game.black;
    topBar.replaceChildren(bar(top));
    bottomBar.replaceChildren(bar(bottom));
  }
  function nav(d) { go(d === 'first' ? 0 : d === 'prev' ? ply - 1 : d === 'next' ? ply + 1 : game.moves.length); }
  async function go(p) {
    ply = Math.max(0, Math.min(game.moves.length, p));
    const pos = positionAt(start, game.moves, ply);
    board.setPosition(pos.fen, { last: pos.last || [], check: pos.check });
    board.setArrows([]);
    moves.render(sans, ply);
    const my = ++token;
    if (!analyse) { evalBox.replaceChildren(); return; }
    if (pos.chess.isGameOver()) { evalBox.replaceChildren(h('span', 'Game over')); return; }
    evalBox.replaceChildren(loading('Analysing…'));
    const r = await engine.analyse({ fen: pos.fen, depth: 16 });
    if (my !== token || !r.lines[0]) return;
    const line = r.lines[0];
    // score from White's point of view
    const white = pos.chess.turn() === 'w' ? line.score : -line.score;
    const mate = line.mate !== undefined && line.mate !== null ? (pos.chess.turn() === 'w' ? line.mate : -line.mate) : null;
    const text = mate !== null ? `Mate in ${Math.abs(mate)} for ${mate > 0 ? 'White' : 'Black'}` : `${white > 0 ? '+' : ''}${(white / 100).toFixed(1)}`;
    const pct = Math.max(3, Math.min(97, 50 + 50 * (2 / (1 + Math.exp(-white / 250)) - 1)));
    const c = new Chess(pos.fen);
    const pv = [];
    for (const u of (line.pv || []).slice(0, 8)) {
      try { pv.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san); } catch { break; }
    }
    evalBox.replaceChildren(h('div.row', h('b', text), h('span.faint', `depth ${line.depth}`)), h('div.eval-bar', h('i', { style: { width: pct + '%' } })),
      h('div', { style: { marginTop: '6px' } }, h('span.faint', 'Best line: '), pv.join(' ')));
    if (r.best) board.setArrows([{ from: r.best.slice(0, 2), to: r.best.slice(2, 4), color: '#3fb8ff' }]);
  }
  drawBars();
  go(ply);
  const unbind = bindArrows(nav);
  return () => { token++; unbind(); };
}
