// Game history: bot games (this browser) and online games (server), each opens in review
import { h, avatarEl, timeAgo, deltaEl, tcLabel, chart, loading } from '../ui.js?v=202612232019';
import { botGames, botRating } from '../store.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { rankBadge } from '../ranks.js?v=202612232019';

let tab = 'bots';

export function render(root) {
  const tabs = h('div.seg');
  const body = h('div');
  const drawTabs = () => tabs.replaceChildren(...[['bots', 'Bot games'], ['online', 'Online games']].map(([k, l]) =>
    h('button' + (tab === k ? '.on' : ''), { onclick: () => { tab = k; drawTabs(); draw(); } }, l)));
  root.append(h('div.page-head', h('div', h('h1', 'Game history'), h('p', 'Click a game to replay it move by move.')), tabs), body);
  drawTabs();

  function draw() {
    body.innerHTML = '';
    if (tab === 'bots') drawBots();
    else drawOnline();
  }

  function drawBots() {
    const r = botRating;
    body.append(h('div.grid.g4', { style: { marginBottom: '16px' } },
      h('div.card.stat', h('b', r.rating), h('span', 'Bot rating'), rankBadge(r.rating)),
      h('div.card.stat', h('b', r.best), h('span', 'Best')),
      h('div.card.stat', h('b', `${r.wins} / ${r.draws} / ${r.losses}`), h('span', 'Win / draw / loss')),
      h('div.card.stat', h('b', r.games ? Math.round((r.wins / r.games) * 100) + '%' : '–'), h('span', 'Win rate'))));
    if (r.history.length > 1) body.append(h('div.card', { style: { marginBottom: '16px' } }, h('h3', 'Bot rating progress'), chart(r.history.map((x) => ({ v: x.r })))));
    const card = h('div.card');
    if (!botGames.length) card.append(h('div.empty', 'No bot games yet.'));
    else card.append(h('table.table', h('thead', h('tr', h('th', 'Opponent'), h('th', 'Result'), h('th', 'Moves'), h('th', 'Time'), h('th', 'Rating'), h('th', 'When'))),
      h('tbody', botGames.map((g) => h('tr.click', { onclick: () => { location.hash = '#/review/bot/' + g.id; } },
        h('td', h('div.row', avatarEl(g.bot.avatar, 'sm'), h('div', h('b', g.bot.name), h('div.faint', g.bot.elo + ' · you played ' + (g.color === 'w' ? 'white' : 'black'))))),
        h('td', h('span.' + (g.score === 1 ? 'good' : g.score === 0 ? 'bad' : 'muted'), g.score === 1 ? 'Won' : g.score === 0 ? 'Lost' : 'Draw'), h('div.faint', g.reason)),
        h('td', Math.ceil(g.moves.length / 2)),
        h('td.muted', tcLabel(g.base, g.inc)),
        h('td', g.rated ? deltaEl(g.delta) : h('span.faint', 'casual')),
        h('td.muted', timeAgo(new Date(g.date).getTime())))))));
    body.append(card);
  }

  async function drawOnline() {
    if (!online.user) {
      body.append(h('div.card.empty', online.configured ? h('span', h('a', { href: '#/login', style: { color: 'var(--accent)' } }, 'Log in'), ' to see your online games.') : 'Online play is not available.'));
      return;
    }
    body.append(loading());
    try {
      const r = await online.call('games_of', { username: online.user.username, limit: 100 });
      body.innerHTML = '';
      body.append(onlineGamesTable(r.games, online.user.id));
    } catch (e) {
      body.replaceChildren(h('div.card.empty', e.message));
    }
  }
  draw();
}

// Table of online games from one player's point of view (also used on profiles)
export function onlineGamesTable(games, meId) {
  const card = h('div.card');
  if (!games.length) { card.append(h('div.empty', 'No finished online games yet.')); return card; }
  card.append(h('table.table', h('thead', h('tr', h('th', 'Opponent'), h('th', 'Result'), h('th', 'Moves'), h('th', 'Time'), h('th', 'Rating'), h('th', 'When'))),
    h('tbody', games.map((g) => {
      const iAmWhite = g.white_id === meId;
      const opp = iAmWhite ? g.black : g.white;
      const score = g.result === '1/2-1/2' ? 0.5 : (g.result === '1-0') === iAmWhite ? 1 : 0;
      const delta = iAmWhite ? g.white_delta : g.black_delta;
      return h('tr.click', { onclick: () => { location.hash = '#/review/online/' + g.id; } },
        h('td', h('div.row', avatarEl(opp ? opp.avatar : 'wP:#888', 'sm'), h('div', h('b', opp ? opp.username : '?'), h('div.faint', (iAmWhite ? g.black_rating : g.white_rating) + ' · ' + (iAmWhite ? 'white' : 'black'))))),
        h('td', h('span.' + (score === 1 ? 'good' : score === 0 ? 'bad' : 'muted'), score === 1 ? 'Won' : score === 0 ? 'Lost' : 'Draw'), h('div.faint', g.reason || '')),
        h('td', Math.ceil((g.moves || []).length / 2)),
        h('td.muted', tcLabel(g.base, g.inc)),
        h('td', g.rated ? deltaEl(delta) : h('span.faint', 'casual')),
        h('td.muted', timeAgo(new Date(g.ended_at || g.created_at).getTime())));
    }))));
  return card;
}
