// Live online game. The server is the source of truth: moves are sent to it and every
// change comes back as a broadcast (with polling as a fallback). Clocks tick locally
// between updates, corrected by the server's time.
import { h, icon, avatarEl, toast, confirmBox, tcLabel, deltaEl, loading, copyText } from '../ui.js?v=202612232019';
import { Board } from '../board.js?v=202612232019';
import { Chess } from '../lib/chess.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { settings } from '../store.js?v=202612232019';
import { moveSound, sounds } from '../sound.js?v=202612232019';
import { rankBadge, checkRankUp } from '../ranks.js?v=202612232019';
import { premoveLegal, playerBar, moveList, navButtons, positionAt, destsOf, bindArrows, materialInfo, kingSquare } from '../gameview.js?v=202612232019';

const START = new Chess().fen();
const STALE_MS = 20000;    // opponent shown as disconnected
const CLAIM_MS = 62000;    // claim button appears (server allows after 60 s)

export async function render(root, [id]) {
  if (!online.configured) { root.append(h('div.card.empty', 'Online play is not available.')); return; }
  root.append(loading('Loading game…'));
  let g;
  try { g = (await online.call('game', { id })).game; } catch (e) { root.innerHTML = ''; root.append(h('div.card.empty', e.message)); return; }
  root.innerHTML = '';

  const meId = online.user && online.user.id;
  let myColor = g.white_id === meId ? 'w' : g.black_id === meId ? 'b' : null;
  let chess = new Chess();
  let viewPly = 0;
  let sending = false;
  let alive = true;
  let snap = { clocks: g.clocks, at: performance.now() };  // clocks as of the last server state
  let offset = 0;            // server time - local time
  let claimed = false;
  let lastStatus = null;
  let shownResult = false;

  const topBar = playerBar(), bottomBar = playerBar();
  const boardHost = h('div');
  const status = h('div.status-line');
  const notice = h('div');
  const moves = moveList((p) => view(p));
  const nav = navButtons((d) => view(d === 'first' ? 0 : d === 'prev' ? viewPly - 1 : d === 'next' ? viewPly + 1 : chess.history().length));
  const actions = h('div.row.wrap');
  const info = h('div.faint');
  root.append(h('div.game',
    h('div.game-board-col', topBar.el, boardHost, bottomBar.el),
    h('div.side-panel',
      h('div.card', h('div.card-head', status, info), notice),
      h('div.card', moves.el, h('div', { style: { marginTop: '10px' } }, nav)),
      h('div.card', actions))));
  const board = new Board(boardHost, { orientation: myColor || 'w', movable: null, dests: (s) => destsOf(chess, s), onMove: playerMove,
    onPremove: (from, to, promo) => { premove = from ? { from, to, promo } : null; } });
  let premove = null;     // a move queued during the opponent's turn
  function runPremove() {
    if (!premove || g.status !== 'active' || !myColor || chess.turn() !== myColor || sending) return;
    const pm = premove;
    premove = null;
    board.setPremove(null);
    if (premoveLegal(chess, pm)) setTimeout(() => playerMove(pm.from, pm.to, pm.promo || 'q'), 30);
    else board.flash(pm.to, 'wrong', 500);
  }

  // --- applying server state ---
  function apply(next, fromBroadcast = false) {
    if (!next || next.id !== id) return;
    const prevLen = chess.history().length;
    const wasActive = g.status;
    g = next;
    myColor = g.white_id === meId ? 'w' : g.black_id === meId ? 'b' : null;
    offset = g.now - Date.now();
    snap = { clocks: g.clocks, at: performance.now() };
    chess = new Chess();
    for (const u of g.moves) chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    const n = chess.history().length;
    if (n === prevLen + 1) {
      const last = chess.history({ verbose: true })[n - 1];
      if (last.color !== myColor) moveSound(last, chess.inCheck());
    }
    if (wasActive === 'open' && g.status === 'active') { sounds.start(); toast('Your opponent is here!', 'The game has started.', 'good'); }
    sync(n > prevLen);
    if (n > prevLen) runPremove();
    if (fromBroadcast) lastServerAt = Date.now();
  }
  let lastServerAt = Date.now();

  function sync(animate) {
    viewPly = chess.history().length;
    const hist = chess.history({ verbose: true });
    const last = hist.length ? [hist[hist.length - 1].from, hist[hist.length - 1].to] : [];
    board.setPosition(chess.fen(), { last, check: chess.inCheck() ? kingSquare(chess, chess.turn()) : null, animate });
    board.setMovable(g.status === 'active' && myColor && chess.turn() === myColor && !sending ? myColor : null);
    // while your own move is being sent you can already premove the next one
    board.setPremovable(g.status === 'active' && myColor && settings.premoves !== false ? myColor : null);
    if (g.status !== 'active') premove = null;
    board.setArrows([]);
    renderAll();
  }
  function view(p) {
    viewPly = Math.max(0, Math.min(chess.history().length, p));
    const pos = positionAt(START, g.moves, viewPly);
    board.setPosition(pos.fen, { last: pos.last || [], check: pos.check });
    board.setMovable(viewPly === chess.history().length && g.status === 'active' && myColor && chess.turn() === myColor ? myColor : null);
    moves.render(chess.history(), viewPly);
  }

  function clocksNow() {
    const c = { ...snap.clocks };
    if (g.status === 'active' && g.base > 0 && g.moves.length >= 2) {
      const side = chess.turn();
      c[side] = Math.max(0, c[side] - (performance.now() - snap.at));
    }
    return c;
  }
  function seenAgo(color) {
    const t = color === 'w' ? g.white_seen : g.black_seen;
    return t ? Date.now() + offset - new Date(t).getTime() : Infinity;
  }

  function renderBars() {
    const bottomColor = board.orientation;
    const topColor = bottomColor === 'w' ? 'b' : 'w';
    const mat = materialInfo(chess.fen());
    const c = clocksNow();
    for (const [bar, color] of [[topBar, topColor], [bottomBar, bottomColor]]) {
      const p = color === 'w' ? g.white : g.black;
      const r = color === 'w' ? g.white_rating : g.black_rating;
      const d = color === 'w' ? g.white_delta : g.black_delta;
      bar.set({ avatar: p ? p.avatar : 'wP:#5b6478', username: p ? p.username : 'Waiting…', ratingText: p ? String(r ?? p.rating) + ((p.rated_games ?? 99) < 20 ? '?' : '') : '' });
      bar.extra(g.status === 'finished' && d !== null && d !== undefined ? deltaEl(d) : (g.status === 'active' && color !== myColor && seenAgo(color) > STALE_MS ? h('span.pill', 'offline') : null));
      bar.material(mat[color]);
      bar.clock(c[color], g.status === 'active' && chess.turn() === color && g.moves.length >= 2, g.base > 0);
    }
  }
  function renderStatus() {
    info.textContent = `${tcLabel(g.base, g.inc)} · ${g.rated ? 'rated' : 'casual'}`;
    if (g.status === 'open') status.replaceChildren(h('span.dot-live'), h('span', 'Waiting for an opponent…'));
    else if (g.status === 'aborted') status.replaceChildren(h('span', 'Game aborted'));
    else if (g.status === 'finished') status.replaceChildren(h('b', resultLine()));
    else if (!myColor) status.replaceChildren(h('span.dot-live'), h('span', 'Watching live'));
    else status.replaceChildren(h('span', chess.turn() === myColor ? (sending ? 'Sending…' : 'Your move') : 'Opponent\'s move'));
    moves.render(chess.history(), viewPly);
  }
  function resultLine() {
    const who = g.result === '1-0' ? 'White wins' : g.result === '0-1' ? 'Black wins' : 'Draw';
    return `${who} · ${g.reason}`;
  }
  function renderNotice() {
    notice.innerHTML = '';
    if (g.status === 'open' && g.creator_id === meId) {
      if (g.private && g.invite_code) {
        const link = location.href.split('#')[0] + '#/join/' + g.invite_code;
        notice.append(h('p.muted', 'Send your friend this link or code:'), h('div.code-box', g.invite_code),
          h('div.row', { style: { marginTop: '8px' } }, h('button.btn.sm', { onclick: () => { copyText(link); toast('Link copied', '', 'good'); } }, icon('link'), 'Copy link')));
      } else notice.append(h('p.muted', 'Your game is listed in the lobby. It starts as soon as someone joins.'));
    }
    if (g.status === 'active' && myColor) {
      const oppColor = myColor === 'w' ? 'b' : 'w';
      if (g.draw_offer === oppColor) {
        notice.append(h('div.notice', { style: { marginTop: '10px' } }, h('span', 'Your opponent offers a draw.'), h('span.spacer'),
          h('button.btn.sm.primary', { onclick: () => act('draw', { what: 'accept' }) }, 'Accept'),
          h('button.btn.sm', { onclick: () => act('draw', { what: 'decline' }) }, 'Decline')));
      } else if (g.draw_offer === myColor) notice.append(h('p.faint', { style: { marginTop: '10px' } }, 'Draw offer sent.'));
      const gone = seenAgo(oppColor);
      if (gone > STALE_MS) {
        notice.append(h('div.notice', { style: { marginTop: '10px' } }, h('span', 'Your opponent seems to be disconnected.'), h('span.spacer'),
          gone > CLAIM_MS ? h('button.btn.sm.primary', { onclick: () => act('claim') }, g.moves.length < 2 ? 'Cancel game' : 'Claim win')
            : h('span.faint', `Claim in ${Math.ceil((CLAIM_MS - gone) / 1000)}s`)));
      }
    }
  }
  function renderActions() {
    actions.innerHTML = '';
    const flip = h('button.btn.sm', { onclick: () => { board.flip(); renderBars(); } }, icon('flip'), 'Flip');
    if (g.status === 'active' && myColor) {
      if (g.moves.length < 2) actions.append(h('button.btn.sm', { onclick: () => act('abort') }, icon('x'), 'Abort'));
      else actions.append(h('button.btn.sm', { disabled: g.draw_offer === myColor, onclick: () => act('draw', { what: 'offer' }) }, icon('hand'), 'Offer draw'));
      actions.append(h('button.btn.sm.danger', { onclick: resign }, icon('flag'), 'Resign'));
    }
    if (g.status === 'open' && g.creator_id === meId) actions.append(h('button.btn.sm.danger', { onclick: () => act('abort').then(() => { location.hash = '#/online'; }) }, 'Cancel game'));
    actions.append(flip);
    if (g.status === 'finished' || g.status === 'aborted') {
      const opp = myColor === 'w' ? g.black : myColor === 'b' ? g.white : null;
      if (opp) actions.append(h('button.btn.sm.primary', { onclick: () => rematch(opp) }, 'Rematch'));
      if (g.status === 'finished') actions.append(h('a.btn.sm', { href: '#/review/online/' + g.id + '?analyse=1' }, icon('chart'), 'Analyse'));
      actions.append(h('a.btn.sm.ghost', { href: '#/online' }, 'Lobby'));
    }
  }
  function renderAll() {
    renderBars();
    renderStatus();
    renderNotice();
    renderActions();
    if (g.status === 'finished' && lastStatus === 'active' && !shownResult) showResult();
    lastStatus = g.status;
  }
  function showResult() {
    shownResult = true;
    const won = myColor && ((g.result === '1-0') === (myColor === 'w')) && g.result !== '1/2-1/2';
    const lost = myColor && !won && g.result !== '1/2-1/2';
    won ? sounds.win() : sounds.end();
    const d = myColor === 'w' ? g.white_delta : myColor === 'b' ? g.black_delta : null;
    const me = myColor === 'w' ? g.white : g.black;
    const banner = h('div.result-banner',
      h('h2', !myColor ? resultLine().split(' · ')[0] : won ? 'You won!' : lost ? 'You lost' : 'Draw'),
      h('p', g.reason[0].toUpperCase() + g.reason.slice(1)),
      d !== null && d !== undefined && me ? h('div.row', { style: { justifyContent: 'center', marginBottom: '14px', gap: '8px' } },
        h('span.muted', 'Rating'), h('b', (myColor === 'w' ? g.white_rating : g.black_rating) + d), deltaEl(d), rankBadge((myColor === 'w' ? g.white_rating : g.black_rating) + d)) : (myColor ? h('p.faint', g.rated ? '' : 'Casual game') : null),
      h('div.row.wrap', { style: { justifyContent: 'center' } },
        myColor ? h('button.btn.primary', { onclick: () => rematch(myColor === 'w' ? g.black : g.white) }, 'Rematch') : null,
        h('a.btn', { href: `#/review/online/${g.id}?analyse=1` }, icon('chart'), 'Analyse'),
        h('a.btn', { href: '#/online' }, 'New game'),
        h('button.btn.ghost', { onclick: () => banner.remove() }, 'Close')));
    board.wrap.appendChild(banner);
    if (d !== null && d !== undefined && myColor) {
      const before = myColor === 'w' ? g.white_rating : g.black_rating;
      setTimeout(() => checkRankUp(before, before + d, 'online'), 900);
    }
    online.refreshMe();
  }

  // --- my actions ---
  async function playerMove(from, to, promo) {
    if (g.status !== 'active' || !myColor || chess.turn() !== myColor || sending || viewPly !== chess.history().length) { sync(false); return; }
    const legal = chess.moves({ verbose: true }).find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === (promo || 'q')));
    if (!legal) { sync(false); return; }
    const uci = from + to + (legal.promotion ? (promo || 'q') : '');
    const ply = g.moves.length;
    // optimistic: show the move right away, the server confirms
    const mv = chess.move({ from, to, promotion: legal.promotion ? (promo || 'q') : undefined });
    moveSound(mv, chess.inCheck());
    sending = true;
    g = { ...g, moves: [...g.moves, uci], draw_offer: g.draw_offer === myColor ? g.draw_offer : null };
    // my clock stops now (locally)
    snap = { clocks: clocksNowBefore(ply), at: performance.now() };
    sync(false);
    try {
      const r = await online.call('move', { id, move: uci, ply });
      sending = false;
      apply(r.game);
    } catch (e) {
      sending = false;
      toast('Move not accepted', e.message, 'bad');
      refetch();
    }
  }
  function clocksNowBefore(ply) {
    const c = { ...snap.clocks };
    if (g.base > 0 && ply >= 2) c[myColor] = Math.max(0, c[myColor] - (performance.now() - snap.at)) + g.inc * 1000;
    return c;
  }
  async function act(action, extra = {}) {
    try { const r = await online.call(action, { id, ...extra }); if (r.game) apply(r.game); } catch (e) { toast('Not possible', e.message, 'warn'); }
  }
  async function resign() {
    if (settings.confirmResign && !(await confirmBox('Resign this game?', 'Your opponent will be awarded the win.', 'Resign', true))) return;
    act('resign');
  }
  async function rematch(opp) {
    if (!opp) return;
    try {
      await online.call('challenge', { username: opp.username, base: g.base, inc: g.inc, rated: g.rated, color: myColor === 'w' ? 'b' : 'w' });
      toast('Rematch offered', `Waiting for ${opp.username} to accept…`, 'good');
    } catch (e) { toast('Could not offer a rematch', e.message, 'bad'); }
  }
  async function refetch() {
    try { apply((await online.call('game', { id })).game); } catch { /* try again on the next poll */ }
  }

  // --- live updates ---
  const unsub = online.channel('cc-game-' + id, {
    update: (p) => { if (p && p.game && !sending) apply(p.game, true); else refetch(); },
  });
  const offNotify = online.onNotify((type, p) => {
    if (type === 'game_start' && p && p.id && p.id !== id && (g.status === 'finished' || g.status === 'aborted')) location.hash = '#/game/' + p.id;
  });
  // poll: keeps "connected" fresh on the server and catches missed broadcasts
  const poll = setInterval(() => { if (alive && !sending && g.status !== 'finished' && g.status !== 'aborted') refetch(); }, 5000);
  // clock + disconnect display
  let noticeAt = 0;
  const tick = setInterval(() => {
    if (!alive || g.status !== 'active') return;
    renderBars();
    const c = clocksNow();
    const side = chess.turn();
    if (myColor && g.base > 0 && g.moves.length >= 2 && c[side] <= 0 && !claimed) {
      claimed = true;
      setTimeout(() => act('claim').finally(() => { claimed = false; }), 400);
    }
    if (myColor) {
      const gone = seenAgo(myColor === 'w' ? 'b' : 'w');
      if (gone > STALE_MS - 1000 && performance.now() - noticeAt > 1000) { noticeAt = performance.now(); renderNotice(); }
    }
  }, 200);
  const unbind = bindArrows((d) => view(d === 'first' ? 0 : d === 'prev' ? viewPly - 1 : d === 'next' ? viewPly + 1 : chess.history().length));

  lastStatus = g.status === 'finished' ? 'finished' : g.status;
  apply(g);
  return () => { alive = false; unsub(); offNotify(); clearInterval(poll); clearInterval(tick); unbind(); };
}
