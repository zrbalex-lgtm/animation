// A game against a bot: board, clocks, bot "speech", undo/hint (makes the game casual), draw
// offers, resignation, result with the bot-rating change, and saving to history
import { h, icon, avatarEl, toast, confirmBox, tcLabel, deltaEl } from '../ui.js?v=202612232019';
import { Board } from '../board.js?v=202612232019';
import { Chess } from '../lib/chess.js?v=202612232019';
import { engine } from '../engine.js?v=202612232019';
import { botMove, thinkTime, botAcceptsDraw, botResigns, uciToMove } from '../bots.js?v=202612232019';
import { botRating, saveBotRating, currentBotGame, addBotGame, local, settings } from '../store.js?v=202612232019';
import { rate, isProvisional } from '../elo.js?v=202612232019';
import { moveSound, sounds } from '../sound.js?v=202612232019';
import { premoveLegal, playerBar, moveList, navButtons, positionAt, destsOf, bindArrows, gameOverReason, hasMatingMaterial, materialInfo, kingSquare, buildPgn } from '../gameview.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { rankBadge, checkRankUp } from '../ranks.js?v=202612232019';

export function render(root) {
  const g = currentBotGame.get();
  if (!g) { location.hash = '#/play'; return; }
  const bot = g.bot;
  const me = online.user ? { name: online.user.username, avatar: online.user.avatar } : { name: local.name, avatar: local.avatar };
  const chess = new Chess();
  for (const u of g.moves) uciToMove(chess, u);
  let viewPly = g.moves.length;   // which position is on the board (can look back during the game)
  let token = 0;                  // invalidates a pending bot move after undo / game end
  let badStreak = 0;
  let lastTick = null;
  let timer = null;
  let thinking = false;
  let savedId = null;     // id of the finished game in the history (for the analysis link)
  const timed = g.base > 0;

  // --- layout ---
  const topBar = playerBar(), bottomBar = playerBar();
  const boardHost = h('div');
  const col = h('div.game-board-col', topBar.el, boardHost, bottomBar.el);
  const speech = h('div.notice', { style: { minHeight: '44px' } });
  const status = h('div.status-line');
  const moves = moveList((ply) => view(ply));
  const nav = navButtons((d) => view(d === 'first' ? 0 : d === 'prev' ? viewPly - 1 : d === 'next' ? viewPly + 1 : g.moves.length));
  const undoBtn = h('button.btn.sm', { onclick: undo, title: 'Take back (makes the game casual)' }, icon('undo'), 'Undo');
  const hintBtn = h('button.btn.sm', { onclick: hint, title: 'Show a good move (makes the game casual)' }, icon('bulb'), 'Hint');
  const drawBtn = h('button.btn.sm', { onclick: offerDraw }, icon('hand'), 'Draw');
  const resignBtn = h('button.btn.sm.danger', { onclick: resign }, icon('flag'), 'Resign');
  const flipBtn = h('button.btn.sm', { onclick: () => { board.flip(); renderBars(); } }, icon('flip'), 'Flip');
  const ratedPill = h('span.pill');
  const panel = h('div.side-panel',
    h('div.card',
      h('div.row', avatarEl(bot.avatar), h('div', h('b', bot.name), h('div.faint', `${bot.elo} Elo · ${bot.tier}`)), h('span.spacer'), ratedPill),
      h('div', { style: { marginTop: '12px' } }, speech)),
    h('div.card', h('div.card-head', status, h('span.faint', tcLabel(g.base, g.inc))), moves.el, h('div', { style: { marginTop: '10px' } }, nav)),
    h('div.card', h('div.row.wrap', undoBtn, hintBtn, drawBtn, resignBtn, flipBtn)));
  root.append(h('div.game', col, panel));

  const board = new Board(boardHost, {
    orientation: g.color,
    movable: null,
    dests: (s) => destsOf(chess, s),
    onMove: playerMove,
    onPremove: (from, to, promo) => { premove = from ? { from, to, promo } : null; },
  });
  let premove = null;     // a move queued while the bot is thinking
  // Plays the queued premove as soon as it is your turn (dropped if it became illegal)
  function runPremove() {
    if (!premove || g.over || chess.turn() !== g.color) return;
    const pm = premove;
    premove = null;
    board.setPremove(null);
    const legal = premoveLegal(chess, pm);
    if (legal) setTimeout(() => playerMove(pm.from, pm.to, pm.promo || 'q'), 40);
    else board.flash(pm.to, 'wrong', 500);
  }

  // --- rendering ---
  function say(key, force = false) {
    const text = bot.lines[key];
    if (!text || text === '—') return;
    if (!force && Math.random() < 0.5) return;
    speech.replaceChildren(h('b', bot.name + ': '), text);
  }
  function renderBars() {
    const flipped = board.orientation !== g.color;
    const myColor = g.color, botColor = myColor === 'w' ? 'b' : 'w';
    const mat = materialInfo(chess.fen());
    const meInfo = { avatar: me.avatar, username: me.name, ratingText: botRating.rating + (isProvisional(botRating.games, 10) ? '?' : '') };
    const botInfo = { avatar: bot.avatar, username: bot.name, ratingText: String(bot.elo), badge: 'BOT' };
    const [top, bottom] = flipped ? [[meInfo, myColor], [botInfo, botColor]] : [[botInfo, botColor], [meInfo, myColor]];
    topBar.set(top[0]); bottomBar.set(bottom[0]);
    const rankOfSide = (c) => rankBadge(c === myColor ? botRating.rating : bot.elo, { size: 'sm' });
    topBar.extra(rankOfSide(top[1])); bottomBar.extra(rankOfSide(bottom[1]));
    topBar.material(mat[top[1]]); bottomBar.material(mat[bottom[1]]);
    const turn = chess.turn();
    topBar.clock(g.clocks[top[1]], !g.over && turn === top[1] && g.moves.length > 0, timed);
    bottomBar.clock(g.clocks[bottom[1]], !g.over && turn === bottom[1] && g.moves.length > 0, timed);
  }
  function renderStatus() {
    ratedPill.textContent = g.rated ? 'Rated' : 'Casual';
    ratedPill.className = 'pill' + (g.rated ? ' accent' : '');
    if (g.over) status.replaceChildren(h('span', g.overText));
    else if (thinking) status.replaceChildren(h('span.dot-live'), h('span', `${bot.name} is thinking…`));
    else status.replaceChildren(h('span', chess.turn() === g.color ? 'Your move' : `${bot.name} to move`));
    const sans = chess.history();
    moves.render(sans, viewPly);
    undoBtn.disabled = g.over || g.moves.length < 1;
    hintBtn.disabled = g.over || chess.turn() !== g.color;
    drawBtn.disabled = g.over || g.moves.length < 2;
    resignBtn.disabled = g.over;
  }
  function view(ply) {
    viewPly = Math.max(0, Math.min(g.moves.length, ply));
    const p = positionAt(new Chess().fen(), g.moves, viewPly);
    board.setPosition(p.fen, { last: p.last || [], check: p.check });
    board.setMovable(viewPly === g.moves.length && !g.over && chess.turn() === g.color ? g.color : null);
    board.setArrows([]);
    renderStatus();
  }
  function sync(animate = true) {
    viewPly = g.moves.length;
    const hist = chess.history({ verbose: true });
    const last = hist.length ? [hist[hist.length - 1].from, hist[hist.length - 1].to] : [];
    board.setPosition(chess.fen(), { last, check: chess.inCheck() ? kingSquare(chess, chess.turn()) : null, animate });
    board.setMovable(!g.over && chess.turn() === g.color ? g.color : null);
    board.setPremovable(!g.over && settings.premoves !== false ? g.color : null);
    if (g.over) premove = null;
    board.setArrows([]);
    renderBars();
    renderStatus();
  }
  const save = () => currentBotGame.set(g);

  // --- clocks ---
  function tick() {
    if (!timed || g.over || g.moves.length === 0) { lastTick = null; return; }
    const now = performance.now();
    if (lastTick !== null) {
      const side = chess.turn();
      const before = g.clocks[side];
      g.clocks[side] -= now - lastTick;
      if (side === g.color && before > 10000 && g.clocks[side] <= 10000) sounds.lowTime();
      if (g.clocks[side] <= 0) {
        g.clocks[side] = 0;
        const other = side === 'w' ? 'b' : 'w';
        const drawn = !hasMatingMaterial(chess, other);
        finish(drawn ? '1/2-1/2' : (other === 'w' ? '1-0' : '0-1'), drawn ? 'timeout vs insufficient material' : 'timeout');
      }
    }
    lastTick = now;
    renderBars();
  }
  if (timed) timer = setInterval(tick, 100);

  // --- moves ---
  function applyMove(uci, by) {
    const mv = uciToMove(chess, uci);
    if (!mv) return null;
    if (timed && g.moves.length > 0) {
      g.clocks[by] += g.inc * 1000;
    }
    g.moves.push(uci);
    lastTick = performance.now();
    moveSound(mv, chess.inCheck());
    return mv;
  }
  function playerMove(from, to, promo) {
    if (g.over || chess.turn() !== g.color || viewPly !== g.moves.length) { sync(); return; }
    const legal = chess.moves({ verbose: true }).find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === (promo || 'q')));
    if (!legal) { sync(); return; }
    applyMove(from + to + (legal.promotion ? (promo || 'q') : ''), g.color);
    if (legal.captured && Math.random() < 0.3) say('blunder');
    sync(false);
    save();
    if (!checkEnd()) botTurn();
  }

  async function botTurn() {
    if (g.over || chess.turn() === g.color) return;
    const my = ++token;
    thinking = true;
    renderStatus();
    try {
      await engine.ready();
      const fenNow = chess.fen();
      const t0 = performance.now();
      // Strong bots resign lost positions instead of playing on forever
      if (bot.elo >= 1000) {
        const ev = await engine.analyse({ fen: fenNow, depth: 10 });
        if (my !== token) return;
        const score = ev.lines[0] ? ev.lines[0].score : 0;
        badStreak = score < -900 ? badStreak + 1 : 0;
        if (botResigns(bot, score, badStreak)) {
          thinking = false;
          say('lose', true);
          finish(g.color === 'w' ? '1-0' : '0-1', `${bot.name} resigned`);
          return;
        }
      }
      const uci = await botMove(bot, chess, { clockMs: timed ? g.clocks[chess.turn()] : null });
      const wait = thinkTime(bot, chess, timed ? g.clocks[chess.turn()] : null) - (performance.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (my !== token || g.over || chess.fen() !== fenNow) return;
      thinking = false;
      const mv = applyMove(uci, chess.turn());
      if (!mv) throw new Error('bot chose an illegal move ' + uci);
      if (mv.captured) say('capture');
      sync(true);
      save();
      if (!checkEnd()) runPremove();
    } catch (e) {
      console.error(e);
      thinking = false;
      toast('Engine problem', 'The bot could not move. Reload the page to continue.', 'bad');
      renderStatus();
    }
  }

  function checkEnd() {
    const r = gameOverReason(chess);
    if (!r) return false;
    finish(r.result, r.reason);
    return true;
  }

  function finish(result, reason) {
    if (g.over) return;
    token++;
    thinking = false;
    g.over = true;
    g.result = result;
    g.reason = reason;
    const score = result === '1/2-1/2' ? 0.5 : (result === '1-0') === (g.color === 'w') ? 1 : 0;
    g.overText = (score === 1 ? 'You won' : score === 0 ? 'You lost' : 'Draw') + ' · ' + reason;
    let delta = null;
    if (g.rated && g.moves.length >= 2) {
      const before = botRating.rating;
      const k = botRating.games < 10 ? 48 : 28;
      const r = rate(before, bot.elo, score, botRating.games, k);
      delta = r.delta;
      botRating.rating = r.rating;
      botRating.games++;
      botRating[score === 1 ? 'wins' : score === 0 ? 'losses' : 'draws']++;
      botRating.best = Math.max(botRating.best, botRating.rating);
      botRating.history.push({ t: Date.now(), r: botRating.rating });
      botRating.history = botRating.history.slice(-300);
      saveBotRating();
      setTimeout(() => checkRankUp(before, botRating.rating, 'bot'), 900);
      document.dispatchEvent(new Event('cc-me'));
    }
    const sans = chess.history();
    savedId = 'b' + Date.now().toString(36);
    addBotGame({
      id: savedId, date: new Date().toISOString(), bot: { id: bot.id, name: bot.name, elo: bot.elo, avatar: bot.avatar },
      color: g.color, result, reason, score, moves: g.moves, sans, base: g.base, inc: g.inc, rated: g.rated && g.moves.length >= 2,
      delta, ratingAfter: botRating.rating,
      pgn: buildPgn({ white: g.color === 'w' ? me.name : bot.name, black: g.color === 'w' ? bot.name : me.name, result, sans }),
    });
    currentBotGame.clear();
    score === 1 ? sounds.win() : sounds.end();
    if (score === 1) say('lose', true); else if (score === 0) say('win', true);
    sync(false);
    showResult(score, reason, delta);
  }

  function showResult(score, reason, delta) {
    const banner = h('div.result-banner',
      h('h2', score === 1 ? 'You won!' : score === 0 ? `${bot.name} won` : 'Draw'),
      h('p', reason[0].toUpperCase() + reason.slice(1)),
      delta !== null ? h('div.row', { style: { justifyContent: 'center', marginBottom: '14px', gap: '8px' } },
        h('span.muted', 'Bot rating'), h('b', botRating.rating), deltaEl(delta), rankBadge(botRating.rating)) : h('p.faint', 'Casual game: rating unchanged'),
      h('div.row.wrap', { style: { justifyContent: 'center' } },
        h('button.btn.primary', { onclick: rematch }, 'Rematch'),
        savedId ? h('a.btn', { href: `#/review/bot/${savedId}?analyse=1` }, icon('chart'), 'Analyse') : null,
        h('a.btn', { href: '#/play' }, 'New bot'),
        h('button.btn.ghost', { onclick: () => banner.remove() }, 'Close')));
    board.wrap.appendChild(banner);
  }
  function rematch() {
    currentBotGame.set({ ...g, color: g.color === 'w' ? 'b' : 'w', moves: [], clocks: { w: g.base * 1000, b: g.base * 1000 },
      rated: g.chosenRated ?? g.rated, over: false, started: Date.now(), result: null, reason: null });
    window.dispatchEvent(new Event('cc-rerender'));
  }

  // --- actions ---
  function makeCasual(why) {
    if (g.rated) toast('Casual game', why + ' — this game no longer counts for your rating.', 'warn');
    g.rated = false;
    save();
  }
  function undo() {
    if (g.over || !g.moves.length) return;
    makeCasual('You took back a move');
    premove = null;
    board.setPremove(null);
    token++;
    thinking = false;
    // back to the last position where it is your move
    do {
      chess.undo();
      g.moves.pop();
    } while (g.moves.length && chess.turn() !== g.color);
    if (chess.turn() !== g.color) { sync(); save(); botTurn(); return; }
    sync();
    save();
  }
  async function hint() {
    if (g.over || chess.turn() !== g.color) return;
    makeCasual('You used a hint');
    renderStatus();
    hintBtn.disabled = true;
    const r = await engine.analyse({ fen: chess.fen(), depth: 14 });
    if (chess.turn() === g.color && !g.over && r.best) {
      board.setArrows([{ from: r.best.slice(0, 2), to: r.best.slice(2, 4), color: '#3ddc97' }]);
    }
    hintBtn.disabled = false;
  }
  async function offerDraw() {
    if (g.over) return;
    const r = await engine.analyse({ fen: chess.fen(), depth: 12 });
    let score = r.lines[0] ? r.lines[0].score : 0;
    if (chess.turn() === g.color) score = -score; // from the bot's side
    if (botAcceptsDraw(bot, score, g.moves.length)) {
      toast(`${bot.name} accepts the draw`, '', 'good');
      finish('1/2-1/2', 'draw agreed');
    } else {
      toast(`${bot.name} declines the draw`, g.moves.length < 30 ? 'Too early for a draw.' : 'The bot wants to play on.');
    }
  }
  async function resign() {
    if (g.over) return;
    if (settings.confirmResign && !(await confirmBox('Resign this game?', `${bot.name} will be awarded the win.`, 'Resign', true))) return;
    finish(g.color === 'w' ? '0-1' : '1-0', 'you resigned');
  }

  // --- start ---
  const unbind = bindArrows((d) => view(d === 'first' ? 0 : d === 'prev' ? viewPly - 1 : d === 'next' ? viewPly + 1 : g.moves.length));
  sync(false);
  if (!engine.available()) toast('No engine', 'This browser cannot run the chess engine.', 'bad', 0);
  if (g.moves.length === 0) { say('hello', true); sounds.start(); }
  else speech.replaceChildren(h('span.faint', 'Game resumed.'));
  if (g.over) {
    showResult(g.result === '1/2-1/2' ? 0.5 : (g.result === '1-0') === (g.color === 'w') ? 1 : 0, g.reason, null);
  } else if (chess.turn() !== g.color) {
    botTurn();
  }
  return () => {
    token++;
    clearInterval(timer);
    unbind();
    if (!g.over) save();
  };
}
