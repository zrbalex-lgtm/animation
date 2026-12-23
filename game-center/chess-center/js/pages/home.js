// Home: quick links, your three ratings, a suggested bot, the daily puzzle and recent games
import { h, icon, avatarEl, pieceUrl, timeAgo, deltaEl, chart, modal } from '../ui.js?v=202612232019';
import { botRating, puzzleLocal, botGames, currentBotGame, local } from '../store.js?v=202612232019';
import { BOTS } from '../bots.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { rankProgress, rankLadder } from '../ranks.js?v=202612232019';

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
  // Ranks: one per rating, with progress to the next division
  const ratings = { Bots: botRating.rating, Puzzles: online_ ? online_.puzzle_rating : puzzleLocal.rating };
  if (online_) ratings.Online = online_.rating;
  root.append(h('div.card', { style: { margin: '18px 0' } },
    h('div.card-head', h('h3', 'Your ranks'), h('button.btn.sm.ghost', { onclick: () => modal({ title: 'All ranks', body: h('div', h('p.muted', { style: { marginBottom: '10px' } }, 'Reach a rating to earn the rank. From Knight up, each rank has three divisions (III → II → I) of 100 points; Grandmaster starts at 2400.'), rankLadder(ratings)) }) }, icon('trophy'), 'All ranks')),
    h('div.grid', { style: { gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '6px 22px' } },
      h('a', { href: '#/play' }, rankProgress('Bot rating', botRating.rating)),
      h('a', { href: '#/puzzles' }, rankProgress('Puzzle rating', ratings.Puzzles)),
      online_ ? h('a', { href: '#/u/' + online_.username }, rankProgress('Online rating', online_.rating))
        : h('a.rank-row', { href: online.configured ? '#/signup' : '#/online' }, h('div', h('div.tag', 'Online rating'), h('b', '—'), h('div.faint', online.configured ? 'Create an account to get an online rank' : 'Online play unavailable'))))));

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
