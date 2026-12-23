// Home: quick links, your three ratings, a suggested bot, the daily puzzle and recent games
import { h, icon, avatarEl, pieceUrl, timeAgo, deltaEl, chart } from '../ui.js';
import { botRating, puzzleLocal, botGames, currentBotGame, local } from '../store.js';
import { BOTS } from '../bots.js';
import { online } from '../online.js';

export function render(root) {
  const name = online.user ? online.user.username : local.name;
  root.append(h('section.hero',
    h('h1', `Welcome${name && name !== 'Guest' ? ', ' + name : ''}! Ready to play?`),
    h('p', 'Climb your bot rating by beating bots near your level, sharpen tactics with puzzles, or challenge real players online.'),
    h('div.row.wrap',
      h('a.btn.primary', { href: '#/play' }, icon('bot'), 'Play a bot'),
      h('a.btn', { href: '#/puzzles' }, icon('puzzle'), 'Solve puzzles'),
      h('a.btn', { href: '#/online' }, icon('globe'), 'Play online')),
    h('div.hero-pieces', ['wN', 'wK', 'bQ'].map((p) => h('img', { src: pieceUrl(p), alt: '' })))));

  const cur = currentBotGame.get();
  if (cur && !cur.over) {
    root.append(h('div.notice', { style: { margin: '16px 0' } }, icon('clock'), h('span', `You have an unfinished game against ${cur.bot.name}.`),
      h('span.spacer'), h('a.btn.sm.primary', { href: '#/play/game' }, 'Resume')));
  }

  // Ratings
  const online_ = online.user;
  root.append(h('div.grid.g3', { style: { margin: '18px 0' } },
    h('a.card.stat', { href: '#/play' }, h('div.tag', 'Bot rating'), h('b', botRating.rating), h('span', `${botRating.games} games · best ${botRating.best}`)),
    h('a.card.stat', { href: '#/puzzles' }, h('div.tag', 'Puzzle rating'), h('b', online_ ? online_.puzzle_rating : puzzleLocal.rating), h('span', `${online_ ? online_.puzzles_solved : puzzleLocal.solved} solved`)),
    online_
      ? h('a.card.stat', { href: '#/u/' + online_.username }, h('div.tag', 'Online rating'), h('b', online_.rating + (online_.games < 20 ? '?' : '')), h('span', `${online_.games} games · ${online_.wins} wins`))
      : h('a.card.stat', { href: online.configured ? '#/signup' : '#/online' }, h('div.tag', 'Online rating'), h('b', '—'), h('span', online.configured ? 'Create an account to play online' : 'Online play unavailable'))));

  // Suggested bot: the closest above your rating
  const sorted = BOTS.slice().sort((a, b) => Math.abs(a.elo - botRating.rating - 50) - Math.abs(b.elo - botRating.rating - 50));
  const bot = sorted[0];
  const cols = h('div.grid', { style: { gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' } });
  cols.append(h('div.card',
    h('div.card-head', h('h3', 'Your next opponent'), h('span.pill.accent', 'Good match')),
    h('div.row', { style: { margin: '12px 0' } }, avatarEl(bot.avatar, 'lg'), h('div', h('b', { style: { fontSize: '18px' } }, bot.name), h('div.muted', `${bot.elo} Elo · ${bot.tier}`), h('div.faint', bot.bio))),
    h('a.btn.primary.block', { href: '#/play?bot=' + bot.id }, 'Challenge ' + bot.name)));
  if (botRating.history.length > 1) {
    cols.append(h('div.card', h('div.card-head', h('h3', 'Bot rating'), h('a.faint', { href: '#/history' }, 'History')),
      chart(botRating.history.map((x) => ({ v: x.r })), { height: 140 })));
  }
  const recent = botGames.slice(0, 5);
  cols.append(h('div.card', h('div.card-head', h('h3', 'Recent games'), h('a.faint', { href: '#/history' }, 'All')),
    recent.length ? h('div.list', recent.map((g) => h('a.item.click', { href: '#/review/bot/' + g.id },
      avatarEl(g.bot.avatar, 'sm'),
      h('div.grow', h('b', g.bot.name), h('div.sub', `${g.reason} · ${timeAgo(new Date(g.date).getTime())}`)),
      h('span.' + (g.score === 1 ? 'good' : g.score === 0 ? 'bad' : 'muted'), g.score === 1 ? 'Win' : g.score === 0 ? 'Loss' : 'Draw'),
      deltaEl(g.delta))))
      : h('div.empty', 'No games yet — pick a bot and play!')));
  root.append(cols);

  root.append(h('div.quick', { style: { marginTop: '18px' } },
    h('a', { href: '#/puzzles/daily' }, icon('fire'), h('b', 'Daily puzzle'), h('span', 'A new puzzle every day')),
    h('a', { href: '#/puzzles/streak' }, icon('bolt'), h('b', 'Puzzle streak'), h('span', 'How many in a row?')),
    h('a', { href: '#/leaderboard' }, icon('trophy'), h('b', 'Leaderboards'), h('span', 'Top players')),
    h('a', { href: '#/players' }, icon('users'), h('b', 'Find players'), h('span', 'Search and challenge'))));
}
