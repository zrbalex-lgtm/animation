// Game review: replay a finished bot or online game and analyse it with Stockfish.
// The analysis grades every move, shows the better move, draws an advantage graph and
// lists the key moments where the game was won or lost.
import { h, icon, avatarEl, loading, copyText, toast } from '../ui.js?v=202612232019';
import { Board } from '../board.js?v=202612232019';
import { Chess } from '../lib/chess.js?v=202612232019';
import { botGames } from '../store.js?v=202612232019';
import { engine } from '../engine.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { moveList, navButtons, positionAt, bindArrows, sansFromUci, buildPgn } from '../gameview.js?v=202612232019';
import { analyseGame, cachedAnalysis, saveAnalysis, GRADES, GRADE_ORDER, winPct, evalText, whoIsWinning } from '../analysis.js?v=202612232019';

const DEPTH = 13;

export async function render(root, [src, id]) {
  let game = null;
  if (src === 'bot') {
    const g = botGames.find((x) => x.id === id);
    if (g) {
      const me = { username: 'You', avatar: 'wP:#8b6cff', rating: g.ratingAfter };
      const bot = { username: g.bot.name, avatar: g.bot.avatar, rating: g.bot.elo };
      game = { white: g.color === 'w' ? me : bot, black: g.color === 'w' ? bot : me, moves: g.moves, result: g.result, reason: g.reason, orientation: g.color, you: g.color };
    }
  } else {
    root.append(loading());
    try {
      const r = await online.call('game', { id });
      const g = r.game;
      const you = online.user && g.white_id === online.user.id ? 'w' : online.user && g.black_id === online.user.id ? 'b' : null;
      game = { white: { ...g.white, rating: g.white_rating }, black: { ...g.black, rating: g.black_rating }, moves: g.moves, result: g.result, reason: g.reason,
        orientation: you || 'w', you };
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
  const cacheKey = `${src}:${id}`;
  let ply = game.moves.length;
  let analysis = cachedAnalysis(cacheKey);
  let running = false;
  let liveEval = false;
  let token = 0;
  let alive = true;

  // --- layout ---
  const boardHost = h('div.grow');
  const evalFill = h('i');
  const evalLabel = h('span');
  const evalBar = h('div.vbar', evalFill, evalLabel);
  const bar = (p) => h('div.player-bar', avatarEl(p.avatar, 'sm'), h('div', h('div.row', h('div.name', p.username), h('span.rating', p.rating ?? ''))));
  const topBar = h('div'), bottomBar = h('div');
  const moves = moveList((p) => go(p));
  const resultText = game.result === '1/2-1/2' ? '½–½' : game.result === '1-0' ? '1–0' : game.result === '0-1' ? '0–1' : '*';
  const pgn = buildPgn({ white: game.white.username, black: game.black.username, result: game.result, sans });

  const moveInfo = h('div.move-info');         // grade of the current move + better move
  const graphBox = h('div');                     // advantage graph
  const summary = h('div');                      // accuracy + counts
  const momentsBox = h('div');                   // key moments
  const analyseCard = h('div.card');
  const liveBox = h('div.faint');

  root.append(h('div.game',
    h('div.game-board-col', topBar, h('div.board-row', evalBar, boardHost), bottomBar),
    h('div.side-panel',
      h('div.card', h('div.card-head', h('h3', 'Review'), h('b', resultText)), h('div.muted', game.reason || ''), moveInfo),
      h('div.card', moves.el, h('div', { style: { marginTop: '10px' } }, navButtons(nav))),
      analyseCard,
      h('div.card',
        h('div.toggle-row', h('div', h('b', 'Live engine'), h('div.faint', 'Deeper look at the position on the board')),
          h('label.switch', h('input', { type: 'checkbox', onchange: (e) => { liveEval = e.target.checked; go(ply); } }), h('i'))),
        liveBox,
        h('div.row.wrap', { style: { marginTop: '10px' } },
          h('button.btn.sm', { onclick: () => { board.flip(); drawBars(); } }, icon('flip'), 'Flip'),
          h('button.btn.sm', { onclick: () => { copyText(pgn); toast('PGN copied', '', 'good'); } }, 'Copy PGN'),
          h('a.btn.sm.ghost', { href: '#/history' }, 'Back'))))));
  root.append(h('div.grid.review-extra', graphBox, summary, momentsBox));

  const board = new Board(boardHost, { orientation: game.orientation, movable: null, dests: () => [] });
  function drawBars() {
    const top = board.orientation === 'w' ? game.black : game.white;
    const bottom = board.orientation === 'w' ? game.white : game.black;
    topBar.replaceChildren(bar(top));
    bottomBar.replaceChildren(bar(bottom));
    evalBar.classList.toggle('flipped', board.orientation === 'b');
  }
  function nav(d) { go(d === 'first' ? 0 : d === 'prev' ? ply - 1 : d === 'next' ? ply + 1 : game.moves.length); }

  // --- the analyse card: button, progress, or done ---
  function drawAnalyseCard(done = 0, total = 0) {
    analyseCard.innerHTML = '';
    if (running) {
      analyseCard.append(h('h3', 'Analysing the game…'),
        h('div.rank-bar', { style: { margin: '10px 0 6px' } }, h('i', { style: { width: Math.round((done / Math.max(1, total)) * 100) + '%' } })),
        h('div.faint', `Position ${done} of ${total} · Stockfish depth ${DEPTH}`));
      return;
    }
    if (!analysis) {
      analyseCard.append(h('h3', 'Game analysis'),
        h('p.muted', { style: { margin: '6px 0 12px' } }, 'See how good each move was, what you should have played instead, and where the game was won or lost.'),
        h('button.btn.primary.block', { onclick: runAnalysis }, icon('chart'), 'Analyse game'));
      return;
    }
    const you = game.you;
    const s = analysis.sides;
    analyseCard.append(h('div.card-head', h('h3', 'Accuracy'), h('button.btn.sm.ghost', { onclick: runAnalysis }, 'Re-run')),
      h('div.acc-row',
        accBox('White', game.white.username, s.w.accuracy, you === 'w'),
        accBox('Black', game.black.username, s.b.accuracy, you === 'b')));
  }
  const accBox = (side, name, acc, mine) => h('div.acc' + (mine ? '.mine' : ''), h('div.tag', side + (mine ? ' · you' : '')), h('b', acc === null ? '–' : acc + '%'), h('span', name));

  async function runAnalysis() {
    if (running) return;
    if (!engine.available()) { toast('No engine', 'This browser cannot run Stockfish.', 'bad'); return; }
    running = true;
    drawAnalyseCard(0, game.moves.length + 1);
    try {
      const a = await analyseGame(start, game.moves, {
        depth: DEPTH,
        onProgress: (d, t) => { if (alive) drawAnalyseCard(d, t); },
        cancelled: () => !alive,
      });
      if (!a || !alive) return;
      analysis = a;
      saveAnalysis(cacheKey, a);
    } catch (e) {
      console.error(e);
      toast('Analysis failed', String(e.message || e), 'bad');
    } finally {
      running = false;
    }
    if (!alive) return;
    drawAnalysis();
    // jump to the first big moment
    const first = analysis.moments.find((m) => m.grade === 'blunder' || m.grade === 'mistake');
    go(first ? first.ply : ply);
  }

  // --- analysis output ---
  function drawAnalysis() {
    drawAnalyseCard();
    if (!analysis) return;
    // advantage graph
    graphBox.className = 'card';
    graphBox.replaceChildren(h('div.card-head', h('h3', 'Advantage'), h('span.faint', 'Above the line: White is better · below: Black')), evalGraph());
    // grade counts per side
    const s = analysis.sides;
    summary.className = 'card';
    summary.replaceChildren(h('h3', { style: { marginBottom: '8px' } }, 'Move quality'),
      h('table.table.grades', h('thead', h('tr', h('th', ''), h('th', game.white.username), h('th', game.black.username))),
        h('tbody', GRADE_ORDER.filter((g) => (s.w.counts[g] || 0) + (s.b.counts[g] || 0) > 0).map((g) =>
          h('tr', h('td', h('span.gdot', { style: { background: GRADES[g].color } }, GRADES[g].sym || ''), GRADES[g].label),
            h('td', s.w.counts[g] || 0), h('td', s.b.counts[g] || 0))))));
    // key moments
    momentsBox.className = 'card';
    const ms = analysis.moments;
    momentsBox.replaceChildren(h('h3', { style: { marginBottom: '8px' } }, 'Key moments'),
      ms.length ? h('div.list', ms.map((m) => h('div.item.click', { onclick: () => go(m.ply) },
        h('span.gdot', { style: { background: GRADES[m.grade].color } }, GRADES[m.grade].sym || '•'),
        h('div.grow', h('b', m.num), ' ', h('span', m.text),
          h('div.sub', `${m.from} → ${m.to}${m.better ? ' · better was ' + m.better : ''}`)))))
        : h('div.empty', 'No big swings — a clean game!'));
  }

  // SVG graph of White's winning chances; click to jump to a move
  let graphCursor = null;
  function evalGraph() {
    const W = 600, H = 150, n = analysis.evals.length;
    const x = (i) => (n <= 1 ? 0 : (i / (n - 1)) * W);
    const y = (e) => H - (winPct(e.cp) / 100) * H;
    let d = `M0,${H / 2}`;
    analysis.evals.forEach((e, i) => { d += `L${x(i).toFixed(1)},${y(e).toFixed(1)}`; });
    d += `L${W},${H / 2}Z`;
    const dots = analysis.moves.filter((m) => ['blunder', 'mistake', 'inaccuracy'].includes(m.grade))
      .map((m) => `<circle cx="${x(m.ply).toFixed(1)}" cy="${y(analysis.evals[m.ply]).toFixed(1)}" r="4.5" fill="${GRADES[m.grade].color}" stroke="#111" stroke-width="1"/>`).join('');
    const wrap = h('div.eval-graph');
    wrap.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#2b2f38"/>
      <clipPath id="egTop"><rect x="0" y="0" width="${W}" height="${H / 2}"/></clipPath>
      <path d="${d}" fill="#eef0f4"/>
      <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#8b6cff" stroke-width="1" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
      <line class="cursor" x1="0" x2="0" y1="0" y2="${H}" stroke="#8b6cff" stroke-width="2" vector-effect="non-scaling-stroke"/>
      ${dots}</svg>`;
    graphCursor = wrap.querySelector('.cursor');
    const pick = (e) => {
      const r = wrap.getBoundingClientRect();
      const i = Math.round(((e.clientX - r.left) / r.width) * (n - 1));
      go(Math.max(0, Math.min(n - 1, i)));
    };
    wrap.addEventListener('click', pick);
    wrap.addEventListener('pointermove', (e) => { if (e.buttons) pick(e); });
    return wrap;
  }

  // --- show a position ---
  function setEvalBar(cp, mate) {
    const pct = winPct(cp);
    evalFill.style.height = pct + '%';
    evalLabel.textContent = evalText(cp, mate).replace('+', '');
    evalLabel.className = pct >= 50 ? 'w' : 'b';
  }
  function drawMoveInfo() {
    moveInfo.innerHTML = '';
    if (!analysis) {
      moveInfo.append(h('p.faint', { style: { marginTop: '8px' } }, ply === 0 ? 'Start position' : `Move ${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${sans[ply - 1]}`));
      return;
    }
    const e = analysis.evals[ply];
    moveInfo.append(h('div.winning', h('b', evalText(e.cp, e.mate)), ' ', whoIsWinning(e.cp, e.mate)));
    if (ply === 0) { moveInfo.append(h('p.faint', 'Start position — use → or click a move.')); return; }
    const m = analysis.moves[ply - 1];
    const G = GRADES[m.grade];
    const num = `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '…'} ${m.san}`;
    moveInfo.append(h('div.grade-box', { style: { borderColor: G.color } },
      h('div.row', h('span.gdot', { style: { background: G.color } }, G.sym || '•'), h('b', `${num} is ${G.phrase}`)),
      h('div.faint', G.note + (m.loss >= 2 ? ` (−${Math.round(m.loss)}% winning chances)` : '')),
      m.bestSan ? h('div.better', h('span', 'Better was '), h('b', m.bestSan), m.bestLine ? h('div.faint', 'Line: ' + m.bestLine) : null) : null,
      m.reply && (m.grade === 'mistake' || m.grade === 'blunder') ? h('div.faint', { style: { marginTop: '4px' } }, 'The punishment: ' + m.reply) : null));
  }
  async function go(p) {
    ply = Math.max(0, Math.min(game.moves.length, p));
    const pos = positionAt(start, game.moves, ply);
    board.setPosition(pos.fen, { last: pos.last || [], check: pos.check });
    const grades = analysis ? analysis.moves.map((m) => GRADES[m.grade]) : null;
    moves.render(sans, ply, grades);
    // arrows: played move (grade colour) and the better move (green)
    const arrows = [];
    if (analysis && ply > 0) {
      const m = analysis.moves[ply - 1];
      if (m.best) {
        arrows.push({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), color: GRADES[m.grade].color });
        arrows.push({ from: m.best.slice(0, 2), to: m.best.slice(2, 4), color: '#3ddc97' });
      }
    }
    board.setArrows(arrows);
    if (analysis) {
      const e = analysis.evals[ply];
      setEvalBar(e.cp, e.mate);
      if (graphCursor) { const x = (ply / Math.max(1, analysis.evals.length - 1)) * 600; graphCursor.setAttribute('x1', x); graphCursor.setAttribute('x2', x); }
    }
    drawMoveInfo();
    const my = ++token;
    if (!liveEval) { liveBox.replaceChildren(); return; }
    if (pos.chess.isGameOver()) { liveBox.replaceChildren(h('span', 'Game over')); return; }
    liveBox.replaceChildren(loading('Analysing…'));
    const r = await engine.analyse({ fen: pos.fen, depth: 18 });
    if (my !== token || !r.lines[0]) return;
    const line = r.lines[0];
    const sign = pos.chess.turn() === 'w' ? 1 : -1;
    const white = sign * line.score;
    const mate = line.mate !== null && line.mate !== undefined ? sign * line.mate : null;
    const c = new Chess(pos.fen);
    const pv = [];
    for (const u of (line.pv || []).slice(0, 8)) {
      try { pv.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined }).san); } catch { break; }
    }
    if (!analysis) setEvalBar(white, mate);
    liveBox.replaceChildren(h('div.row', h('b', evalText(white, mate)), h('span.faint', `depth ${line.depth}`)),
      h('div', { style: { marginTop: '6px' } }, h('span.faint', 'Best line: '), pv.join(' ')));
    if (r.best && !(analysis && ply > 0 && analysis.moves[ply - 1].best)) board.setArrows([{ from: r.best.slice(0, 2), to: r.best.slice(2, 4), color: '#3fb8ff' }]);
  }

  drawBars();
  if (!analysis) { evalFill.style.height = '50%'; evalLabel.textContent = ''; }
  drawAnalysis();
  go(ply);
  const unbind = bindArrows(nav);
  // #/review/...?analyse=1 starts the analysis right away
  if (!analysis && /[?&]analyse=1/.test(location.hash)) runAnalysis();
  return () => { alive = false; token++; unbind(); };
}
