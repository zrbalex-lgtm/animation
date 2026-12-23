// Player profile: ratings, stats, rating charts, recent games and the challenge button
import { h, icon, avatarEl, loading, chart, toast, modal, tcLabel, tcCategory, timeAgo } from '../ui.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { TIME_CONTROLS } from './play.js?v=202612232019';
import { onlineGamesTable } from './history.js?v=202612232019';
import { rankBadge } from '../ranks.js?v=202612232019';

export async function render(root, [username]) {
  if (!online.configured) { root.append(h('div.card.empty', 'Online features are not available.')); return; }
  root.append(loading());
  let r;
  try { r = await online.call('profile', { username }); } catch (e) { root.innerHTML = ''; root.append(h('div.card.empty', e.message)); return; }
  root.innerHTML = '';
  const p = r.profile;
  const isMe = online.user && online.user.id === p.id;
  const winRate = p.games ? Math.round((p.wins / p.games) * 100) : 0;
  const puzzleTotal = p.puzzles_solved + p.puzzles_failed;

  root.append(h('div.card', { style: { marginBottom: '16px' } },
    h('div.row.wrap', { style: { gap: '18px' } },
      avatarEl(p.avatar, 'xl'),
      h('div', { style: { flex: '1' } },
        h('h1', p.username),
        h('div.muted', `Joined ${new Date(p.created_at).toLocaleDateString()} · last seen ${timeAgo(new Date(p.last_seen).getTime())}`)),
      isMe ? h('a.btn', { href: '#/settings' }, icon('gear'), 'Edit profile')
        : online.user ? h('button.btn.primary', { onclick: () => challengeDialog(p.username) }, icon('swords'), 'Challenge')
          : h('a.btn.primary', { href: '#/login' }, 'Log in to challenge'))));

  root.append(h('div.grid.g4', { style: { marginBottom: '16px' } },
    h('div.card.stat', h('div.tag', 'Online rating'), h('b', p.rating + (p.rated_games < 20 ? '?' : '')), h('span', `best ${p.best_rating}`), rankBadge(p.rating)),
    h('div.card.stat', h('div.tag', 'Puzzle rating'), h('b', p.puzzle_rating), h('span', `${p.puzzles_solved} solved · ${puzzleTotal ? Math.round((p.puzzles_solved / puzzleTotal) * 100) : 0}% accuracy`), rankBadge(p.puzzle_rating)),
    h('div.card.stat', h('div.tag', 'Record'), h('b', `${p.wins} / ${p.draws} / ${p.losses}`), h('span', `${p.games} games · ${winRate}% wins`)),
    h('div.card.stat', h('div.tag', 'Win streak'), h('b', p.win_streak), h('span', `best ${p.best_streak}`))));

  const charts = h('div.grid', { style: { gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px', marginBottom: '16px' } });
  charts.append(h('div.card', h('h3', 'Online rating'), r.history.length > 1 ? chart([{ v: 1200 }, ...r.history.map((x) => ({ v: x.rating }))], { height: 150 }) : h('div.empty', 'Not enough rated games yet.')));
  charts.append(h('div.card', h('h3', 'Puzzle rating'), r.puzzleHistory.length > 1 ? chart([{ v: 1500 }, ...r.puzzleHistory.map((x) => ({ v: x.rating }))], { height: 150 }) : h('div.empty', 'Not enough puzzles yet.')));
  root.append(charts);
  root.append(h('h3', { style: { margin: '6px 0 10px' } }, 'Recent games'), onlineGamesTable(r.recent, p.id));
}

export async function challengeDialog(username) {
  const s = { tc: [300, 0], rated: true, color: 'random' };
  const body = h('div');
  const draw = () => body.replaceChildren(
    h('h4', 'Time control'),
    h('div.tc-grid', { style: { margin: '8px 0 14px' } }, TIME_CONTROLS.map((tc) => h('button.tc' + (tc[0] === s.tc[0] && tc[1] === s.tc[1] ? '.on' : ''), { onclick: () => { s.tc = tc; draw(); } }, h('b', tcLabel(...tc)), h('span', tcCategory(...tc))))),
    h('div.toggle-row', h('b', 'Mode'), h('div.seg', [[true, 'Rated'], [false, 'Casual']].map(([v, l]) => h('button' + (s.rated === v ? '.on' : ''), { onclick: () => { s.rated = v; draw(); } }, l)))),
    h('div.toggle-row', h('b', 'Your color'), h('div.seg', [['w', 'White'], ['random', 'Random'], ['b', 'Black']].map(([v, l]) => h('button' + (s.color === v ? '.on' : ''), { onclick: () => { s.color = v; draw(); } }, l)))));
  draw();
  const ok = await modal({ title: `Challenge ${username}`, body, actions: [{ label: 'Cancel', value: false }, { label: 'Send challenge', value: true, primary: true }] });
  if (!ok) return;
  try {
    await online.call('challenge', { username, base: s.tc[0], inc: s.tc[1], rated: s.rated, color: s.color });
    toast('Challenge sent', `You'll be taken to the game when ${username} accepts.`, 'good');
    online.loadChallenges();
  } catch (e) { toast('Could not send the challenge', e.message, 'bad'); }
}
