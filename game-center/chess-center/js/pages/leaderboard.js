// Leaderboards: online rating, puzzle rating, most wins, best win streak
import { h, avatarEl, loading } from '../ui.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { rankBadge } from '../ranks.js?v=202612232019';

const BOARDS = {
  rating: ['Online rating', (p) => p.rating + (p.rated_games < 20 ? '?' : ''), (p) => `${p.wins}W ${p.draws}D ${p.losses}L`],
  puzzle: ['Puzzle rating', (p) => p.puzzle_rating, (p) => `${p.puzzles_solved} solved`],
  wins: ['Most wins', (p) => p.wins, (p) => `${p.games} games · rating ${p.rating}`],
  streak: ['Best win streak', (p) => p.best_streak, (p) => `rating ${p.rating}`],
};
let kind = 'rating';

export function render(root) {
  const tabs = h('div.seg');
  const body = h('div');
  root.append(h('div.page-head', h('div', h('h1', 'Leaderboards'), h('p', 'The best players on Chess Center.')), tabs), body);
  if (!online.configured) { body.append(h('div.card.empty', 'Online features are not available.')); return; }
  const drawTabs = () => tabs.replaceChildren(...Object.entries(BOARDS).map(([k, [l]]) =>
    h('button' + (kind === k ? '.on' : ''), { onclick: () => { kind = k; drawTabs(); load(); } }, l)));
  let n = 0;
  async function load() {
    const my = ++n;
    body.replaceChildren(loading());
    try {
      const r = await online.call('leaderboard', { kind });
      if (my !== n) return;
      const [, value, sub] = BOARDS[kind];
      body.innerHTML = '';
      if (!r.players.length) { body.append(h('div.card.empty', 'Nobody here yet — be the first!')); return; }
      body.append(h('div.card', h('table.table', h('thead', h('tr', h('th', '#'), h('th', 'Player'), h('th', BOARDS[kind][0]))),
        h('tbody', r.players.map((p, i) => h('tr.click' + (online.user && p.id === online.user.id ? '.me' : ''), { onclick: () => { location.hash = '#/u/' + p.username; } },
          h('td', h('b', i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1)),
          h('td', h('div.row', avatarEl(p.avatar, 'sm'), h('div', h('b', p.username), h('div.faint', sub(p))))),
          h('td', h('b', { style: { fontSize: '18px' } }, value(p)), kind === 'rating' || kind === 'puzzle' ? h('div', rankBadge(kind === 'rating' ? p.rating : p.puzzle_rating, { size: 'sm' })) : null)))))));
    } catch (e) {
      body.replaceChildren(h('div.card.empty', e.message));
    }
  }
  drawTabs();
  load();
}
