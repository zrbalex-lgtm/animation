// Puzzle trainer: rated puzzles, daily puzzle, themes, streak mode and history.
// Logged-in players get their puzzle rating from the server (which re-checks the moves);
// guests keep a rating in this browser.
import { h, icon, toast, chart, deltaEl, loading, timeAgo } from '../ui.js?v=202612232019';
import { Board } from '../board.js?v=202612232019';
import { Chess } from '../lib/chess.js?v=202612232019';
import { nextPuzzle, dailyPuzzle, puzzleById, puzzleRate, explain, THEMES } from '../puzzles.js?v=202612232019';
import { puzzleLocal, savePuzzleLocal, settings, saveSettings } from '../store.js?v=202612232019';
import { moveSound, sounds } from '../sound.js?v=202612232019';
import { destsOf, kingSquare } from '../gameview.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { rankBadge, checkRankUp } from '../ranks.js?v=202612232019';

let theme = null;

export function render(root, [mode = 'rated']) {
  if (mode === 'history') return renderHistory(root);
  const tabs = h('div.seg', [['rated', 'Rated'], ['daily', 'Daily'], ['streak', 'Streak'], ['history', 'History']].map(([m, label]) =>
    h('button' + (m === mode ? '.on' : ''), { onclick: () => { location.hash = '#/puzzles/' + m; } }, label)));
  root.append(h('div.page-head', h('div', h('h1', 'Puzzles'), h('p', 'Find the best move. Your puzzle rating is separate from your game rating.')), tabs));

  const boardHost = h('div');
  const col = h('div.game-board-col', boardHost);
  const info = h('div.puzzle-info');
  const side = h('div.side-panel', info);
  root.append(h('div.game', col, side));

  const board = new Board(boardHost, { movable: null, dests: (s) => destsOf(chess, s), onMove: onMove });
  let chess = new Chess();
  let p = null;          // current puzzle
  let step = 0;          // index into p.moves of the next expected move
  let failed = false;    // made a mistake (or took a hint / the solution)
  let done = false;
  let attempt = [];      // moves the player tried (for the server check)
  let token = 0;
  // streak mode state
  const streak = { count: 0, rating: 800, results: [], over: false };

  const myRating = () => online.user ? online.user.puzzle_rating : puzzleLocal.rating;
  const myAttempts = () => online.user ? (online.user.puzzles_solved + online.user.puzzles_failed) : puzzleLocal.attempts;

  async function load(next) {
    const my = ++token;
    info.replaceChildren(loading('Finding a puzzle…'));
    try {
      if (next) p = next;
      else if (mode === 'daily') p = await dailyPuzzle();
      else if (mode === 'streak') p = await nextPuzzle(streak.rating, null);
      else p = await nextPuzzle(myRating(), theme);
    } catch (e) {
      p = null;
    }
    if (my !== token) return;
    if (!p) { info.replaceChildren(h('div.card.empty', 'No puzzle available right now. Check your connection and try again.')); return; }
    chess = new Chess(p.fen);
    step = 0;
    failed = false;
    done = false;
    attempt = [];
    const playerColor = chess.turn() === 'w' ? 'b' : 'w';
    board.setOrientation(playerColor);
    board.setPosition(p.fen, { last: [], check: null, animate: false });
    board.setArrows([]);
    board.setMovable(null);
    renderInfo(null);
    // The opponent's move that sets up the puzzle
    setTimeout(() => { if (my === token) playOpponent(); }, 600);
  }

  function playOpponent() {
    const u = p.moves[step];
    const mv = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
    step++;
    board.setPosition(chess.fen(), { last: [mv.from, mv.to], check: chess.inCheck() ? kingSquare(chess, chess.turn()) : null });
    moveSound(mv, chess.inCheck());
    if (!done) board.setMovable(chess.turn());
    renderInfo(null);
  }

  function onMove(from, to, promo) {
    if (done || !p) return;
    const legal = chess.moves({ verbose: true }).find((m) => m.from === from && m.to === to && (!m.promotion || m.promotion === (promo || 'q')));
    if (!legal) { board.setPosition(chess.fen()); return; }
    const uci = from + to + (legal.promotion ? (promo || 'q') : '');
    attempt.push(uci);
    const expectedMove = p.moves[step];
    const test = new Chess(chess.fen());
    test.move({ from, to, promotion: legal.promotion ? (promo || 'q') : undefined });
    const isMate = test.isCheckmate();
    if (uci === expectedMove || isMate) {
      const mv = chess.move({ from, to, promotion: legal.promotion ? (promo || 'q') : undefined });
      step++;
      board.setPosition(chess.fen(), { last: [mv.from, mv.to], check: chess.inCheck() ? kingSquare(chess, chess.turn()) : null });
      moveSound(mv, chess.inCheck());
      if (step >= p.moves.length || isMate) {
        finish(!failed);
      } else {
        board.setMovable(null);
        renderInfo({ kind: 'ok', title: 'Best move! Keep going…' });
        setTimeout(() => { if (!done) playOpponent(); }, 450);
      }
    } else {
      // Wrong: show it briefly, then take it back
      const mv = chess.move({ from, to, promotion: legal.promotion ? (promo || 'q') : undefined });
      board.setPosition(chess.fen(), { last: [mv.from, mv.to] });
      board.flash(to, 'wrong', 700);
      sounds.bad();
      chess.undo();
      setTimeout(() => {
        if (done) return;
        board.setPosition(chess.fen(), { last: [] });
        board.setMovable(chess.turn());
      }, 550);
      if (!failed) {
        failed = true;
        if (mode === 'streak') { finish(false); return; }
        submit(false);
      }
      renderInfo({ kind: 'no', title: 'That\'s not it.', text: 'Try again, or see the solution.' });
    }
  }

  async function finish(success) {
    done = true;
    board.setMovable(null);
    if (success) sounds.good();
    if (mode === 'streak') {
      streak.results.push(success);
      if (success) {
        streak.count++;
        streak.rating += 60 + Math.round(Math.random() * 40);
        puzzleLocal.streakBest = Math.max(puzzleLocal.streakBest, streak.count);
        savePuzzleLocal();
        renderInfo({ kind: 'ok', title: `Solved! Streak: ${streak.count}` });
        setTimeout(() => load(), 900);
      } else {
        streak.over = true;
        sounds.end();
        renderInfo({ kind: 'no', title: `Streak over: ${streak.count} solved`, text: 'Here is the solution.' });
        showSolution();
      }
      return;
    }
    // Only the first try counts (a failure was already submitted)
    if (success && !failed) await submit(true);
    else renderInfo(lastFeedback);
  }

  let lastFeedback = null;
  async function submit(success) {
    // casual mode: nothing is rated or sent to the server, the puzzle is only remembered as seen
    if (mode === 'rated' && settings.puzzleRated === false) {
      if (!puzzleLocal.seen.includes(p.id)) {
        puzzleLocal.seen.push(p.id);
        puzzleLocal.history.push({ id: p.id, t: Date.now(), ok: success, pr: p.rating, d: null, r: myRating(), casual: true, themes: p.themes.slice(0, 4) });
        savePuzzleLocal();
      }
      lastFeedback = success ? { kind: 'ok', title: 'Solved!', text: 'Casual mode — rating unchanged.' }
        : { kind: 'no', title: 'That\'s not it.', text: 'Try again, or see the solution. (Casual mode — rating unchanged.)' };
      renderInfo(lastFeedback);
      return;
    }
    if (mode === 'daily' && puzzleLocal.seen.includes(p.id)) {
      lastFeedback = { kind: success ? 'ok' : 'no', title: success ? 'Solved!' : 'Not quite.', text: 'You already played this puzzle, so your rating stays the same.' };
      renderInfo(lastFeedback);
      return;
    }
    let delta, after;
    const beforeRating = myRating();
    if (online.user) {
      try {
        const r = await online.call('puzzle_result', {
          puzzle: { id: p.id, source: p.source, lichessId: p.lichessId, rating: p.rating }, moves: attempt, success,
        });
        delta = r.delta;
        after = r.rating;
        online.user.puzzle_rating = r.rating;
        online.user.puzzles_solved = r.solved;
        online.user.puzzles_failed = r.failed;
      } catch (e) {
        toast('Could not save the result', e.message, 'warn');
      }
    }
    // Local record (and the rating for guests)
    if (!puzzleLocal.seen.includes(p.id)) {
      const r = puzzleRate(puzzleLocal.rating, p.rating, success, puzzleLocal.attempts);
      if (!online.user) { delta = r.delta; after = r.rating; puzzleLocal.rating = r.rating; }
      puzzleLocal.attempts++;
      puzzleLocal[success ? 'solved' : 'failed']++;
      puzzleLocal.seen.push(p.id);
      puzzleLocal.history.push({ id: p.id, t: Date.now(), ok: success, pr: p.rating, d: delta ?? null, r: after ?? puzzleLocal.rating, themes: p.themes.slice(0, 4) });
      savePuzzleLocal();
    }
    if (after !== undefined) checkRankUp(beforeRating, after, 'puzzle');
    lastFeedback = success
      ? { kind: 'ok', title: 'Solved!', delta }
      : { kind: 'no', title: 'That\'s not it.', text: 'Try again, or see the solution.', delta };
    renderInfo(lastFeedback);
  }

  function hint() {
    if (done || !p) return;
    const u = p.moves[step];
    board.mark('hint', [u.slice(0, 2)]);
    if (!failed && mode !== 'streak') { failed = true; submit(false); }
    else if (mode === 'streak') toast('Hint used', 'The streak continues, but no more hints next time!', 'warn');
  }

  // Plays the rest of the solution with a short pause between moves
  async function showSolution() {
    if (!p) return;
    if (!failed && !done && mode !== 'streak') { failed = true; await submit(false); }
    done = true;
    board.setMovable(null);
    const my = token;
    while (step < p.moves.length && my === token) {
      const u = p.moves[step];
      const mv = chess.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || undefined });
      step++;
      board.setPosition(chess.fen(), { last: [mv.from, mv.to], check: chess.inCheck() ? kingSquare(chess, chess.turn()) : null });
      if (step % 2 === 0) board.setArrows([{ from: mv.from, to: mv.to, color: '#3ddc97' }]);
      moveSound(mv, chess.inCheck());
      await new Promise((r) => setTimeout(r, 750));
    }
    lastFeedback = { kind: 'no', title: 'Here is the solution', delta: lastFeedback ? lastFeedback.delta : undefined };
    renderInfo(lastFeedback, true);
  }

  function renderInfo(fb, showExplain = false) {
    info.innerHTML = '';
    const rating = myRating();
    const playerColor = p ? (new Chess(p.fen).turn() === 'w' ? 'b' : 'w') : 'w';
    info.append(h('div.card',
      h('div.card-head', h('div', h('div.tag', mode === 'streak' ? 'Streak' : mode === 'daily' ? 'Daily puzzle' : settings.puzzleRated === false ? 'Puzzle rating · casual' : 'Your puzzle rating'),
        h('div.row', h('b', { style: { fontSize: '30px', fontFamily: 'var(--display)' } }, mode === 'streak' ? streak.count : rating), fb && fb.delta !== undefined ? deltaEl(fb.delta) : null),
        mode === 'streak' ? null : rankBadge(rating)),
      p ? h('div', { style: { textAlign: 'right' } }, h('div.tag', 'Puzzle'), h('b', p.rating)) : null),
      p ? h('div.row', { style: { gap: '8px' } }, h('span', { style: { width: '14px', height: '14px', borderRadius: '4px', background: playerColor === 'w' ? '#fff' : '#111', border: '1px solid var(--line)' } }),
        h('b', done ? 'Puzzle complete' : `Find the best move for ${playerColor === 'w' ? 'White' : 'Black'}`)) : null,
      mode === 'streak' ? h('div.streak-dots', { style: { marginTop: '12px' } }, streak.results.map((r) => h('i.' + (r ? 'ok' : 'no')))) : null));
    if (fb) {
      const ex = p && (fb.kind === 'no' || showExplain) && done ? explain(p) : null;
      info.append(h('div.puzzle-feedback.' + fb.kind, icon(fb.kind === 'ok' ? 'check' : 'x'),
        h('div', fb.title, fb.text ? h('p', fb.text) : null, ex ? h('p', ex.text) : null, ex ? h('p', h('b', 'Solution: '), ex.line) : null)));
    }
    const btns = h('div.row.wrap');
    if (!done) btns.append(h('button.btn.sm', { onclick: hint }, icon('bulb'), 'Hint'), h('button.btn.sm', { onclick: showSolution }, 'Solution'));
    if (done && !(mode === 'streak' && !streak.over)) {
      btns.append(h('button.btn.primary', { onclick: () => {
        if (mode === 'streak' && streak.over) { Object.assign(streak, { count: 0, rating: 800, results: [], over: false }); }
        if (mode === 'daily') { location.hash = '#/puzzles/rated'; return; }
        load();
      } }, mode === 'streak' && streak.over ? 'New streak' : 'Next puzzle', icon('chev-r')));
      if (done && !failed && mode !== 'streak') btns.append(h('button.btn.sm', { onclick: () => renderInfo(fb, true) }, 'Explain'));
    }
    if (p && p.url) btns.append(h('a.btn.sm.ghost', { href: p.url, target: '_blank', rel: 'noopener' }, 'On Lichess'));
    info.append(h('div.card', btns));
    if (mode === 'rated') {
      info.append(h('div.card', h('div.toggle-row', h('div', h('b', 'Rated puzzles'), h('div.faint', settings.puzzleRated === false ? 'Casual: your puzzle rating stays the same' : 'Each first try changes your puzzle rating')),
        h('label.switch', h('input', { type: 'checkbox', checked: settings.puzzleRated !== false, onchange: (e) => { settings.puzzleRated = e.target.checked; saveSettings(); renderInfo(lastFeedback); } }), h('i')))));
      info.append(h('div.card', h('h3', { style: { marginBottom: '10px' } }, 'Themes'),
        h('div.theme-chips', h('button' + (!theme ? '.on' : ''), { onclick: () => { theme = null; load(); } }, 'Any'),
          Object.entries(THEMES).map(([k, v]) => h('button' + (theme === k ? '.on' : ''), { onclick: () => { theme = k; load(); } }, v)))));
    }
    const hist = puzzleLocal.history.slice(-60);
    const solved = online.user ? online.user.puzzles_solved : puzzleLocal.solved;
    const tot = myAttempts();
    info.append(h('div.card',
      h('div.grid.g3', { style: { gridTemplateColumns: 'repeat(3,1fr)' } },
        h('div.stat', h('b', solved), h('span', 'Solved')),
        h('div.stat', h('b', tot ? Math.round((solved / tot) * 100) + '%' : '–'), h('span', 'Accuracy')),
        h('div.stat', h('b', puzzleLocal.streakBest), h('span', 'Best streak'))),
      hist.length > 1 ? h('div', { style: { marginTop: '12px' } }, chart(hist.map((x) => ({ v: x.r })), { height: 120 })) : null));
  }

  // Start: a specific puzzle (#/puzzles/rated?id=...) is not supported in the hash; load one
  const qid = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (qid) puzzleById(qid).then((x) => load(x));
  else load();
  return () => { token++; };
}

function renderHistory(root) {
  root.append(h('div.page-head', h('div', h('h1', 'Puzzle history'), h('p', 'Every puzzle you played in this browser.')),
    h('a.btn', { href: '#/puzzles/rated' }, 'Back to puzzles')));
  const rows = puzzleLocal.history.slice().reverse();
  const card = h('div.card');
  root.append(h('div.grid.g4', { style: { marginBottom: '16px' } },
    h('div.card.stat', h('b', online.user ? online.user.puzzle_rating : puzzleLocal.rating), h('span', 'Puzzle rating')),
    h('div.card.stat', h('b', puzzleLocal.solved), h('span', 'Solved')),
    h('div.card.stat', h('b', puzzleLocal.failed), h('span', 'Failed')),
    h('div.card.stat', h('b', puzzleLocal.streakBest), h('span', 'Best streak'))));
  if (rows.length > 1) root.append(h('div.card', { style: { marginBottom: '16px' } }, h('h3', 'Rating progress'), chart(puzzleLocal.history.map((x) => ({ v: x.r })))));
  if (!rows.length) card.append(h('div.empty', 'No puzzles yet. ', h('a', { href: '#/puzzles/rated', style: { color: 'var(--accent)' } }, 'Solve your first one')));
  else card.append(h('table.table', h('thead', h('tr', h('th', 'Result'), h('th', 'Puzzle'), h('th', 'Themes'), h('th', 'Change'), h('th', 'When'))),
    h('tbody', rows.map((r) => h('tr.click', { onclick: () => { location.hash = '#/puzzles/rated?id=' + r.id; } },
      h('td', r.ok ? h('span.good', '✓ Solved') : h('span.bad', '✗ Failed')),
      h('td', r.pr),
      h('td.muted', (r.themes || []).map((t) => THEMES[t] || t).join(', ')),
      h('td', r.casual ? h('span.faint', 'casual') : deltaEl(r.d)),
      h('td.muted', timeAgo(r.t)))))));
  root.append(card);
}
