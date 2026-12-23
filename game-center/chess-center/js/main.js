// App shell: hash router, sidebar state, theme
import { applyTheme, local, botRating } from './store.js?v=202612232019';
import { h, avatarEl, toast, tcLabel } from './ui.js?v=202612232019';
import { sounds } from './sound.js?v=202612232019';
import { online } from './online.js?v=202612232019';
import * as home from './pages/home.js?v=202612232019';
import * as play from './pages/play.js?v=202612232019';
import * as botgame from './pages/botgame.js?v=202612232019';
import * as puzzles from './pages/puzzles.js?v=202612232019';
import * as lobby from './pages/lobby.js?v=202612232019';
import * as onlinegame from './pages/onlinegame.js?v=202612232019';
import * as players from './pages/players.js?v=202612232019';
import * as profile from './pages/profile.js?v=202612232019';
import * as history from './pages/history.js?v=202612232019';
import * as review from './pages/review.js?v=202612232019';
import * as leaderboard from './pages/leaderboard.js?v=202612232019';
import * as settingsPage from './pages/settings.js?v=202612232019';
import * as auth from './pages/auth.js?v=202612232019';
import { rankBadge } from './ranks.js?v=202612232019';

const routes = [
  [/^$/, home, 'home'],
  [/^play$/, play, 'play'],
  [/^play\/game$/, botgame, 'play'],
  [/^puzzles(?:\/(\w+))?$/, puzzles, 'puzzles'],
  [/^online$/, lobby, 'online'],
  [/^game\/([\w-]+)$/, onlinegame, 'online'],
  [/^join\/([\w-]+)$/, lobby, 'online', 'join'],
  [/^players$/, players, 'players'],
  [/^u\/([\w-]+)$/, profile, 'players'],
  [/^history$/, history, 'history'],
  [/^review\/(\w+)\/([\w-]+)$/, review, 'history'],
  [/^leaderboard$/, leaderboard, 'leaderboard'],
  [/^settings$/, settingsPage, 'settings'],
  [/^(login|signup)$/, auth, ''],
];

const main = document.getElementById('main');
let cleanup = null;

async function route() {
  const path = location.hash.replace(/^#\/?/, '').split('?')[0].replace(/\/$/, '');
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  main.innerHTML = '';
  window.scrollTo(0, 0);
  let found = routes.find(([re]) => re.test(path));
  if (!found) found = routes[0];
  const [re, page, nav, mode] = found;
  const params = path.match(re).slice(1);
  document.querySelectorAll('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === nav));
  const container = h('div.page');
  main.appendChild(container);
  try {
    const c = await page.render(container, params, mode);
    if (typeof c === 'function') cleanup = c;
  } catch (e) {
    console.error(e);
    container.append(h('div.card', h('h2', 'Something went wrong'), h('p.muted', String(e.message || e))));
  }
}

// Sidebar: who is playing (online account or guest)
export function renderMe() {
  const card = document.getElementById('meCard');
  card.innerHTML = '';
  const u = online.user;
  if (u) {
    card.href = '#/u/' + u.username;
    card.append(avatarEl(u.avatar), h('div.who', h('b', u.username), h('small', `${u.rating}${u.games < 20 ? '?' : ''} · puzzles ${u.puzzle_rating}`), rankBadge(u.rating, { size: 'sm' })));
  } else {
    card.href = online.configured ? '#/login' : '#/settings';
    card.append(avatarEl(local.avatar),
      h('div.who', h('b', local.name || 'Guest'), h('small', online.configured ? 'Log in to play online' : 'Offline mode'), rankBadge(botRating.rating, { size: 'sm' })));
  }
}

// Global notifications: new challenges and games that started (e.g. an invite was accepted)
online.onNotify((type, p) => {
  if (type === 'challenges') {
    for (const c of p.fresh || []) {
      sounds.notify();
      toast(`${c.from_user.username} challenges you`, `${tcLabel(c.base, c.inc)} · ${c.rated ? 'rated' : 'casual'}`, '', 12000,
        { label: 'View', run: () => { location.hash = '#/online'; } });
    }
  }
  if (type === 'game_start' && p && p.id && !location.hash.startsWith('#/game/' + p.id) && !location.hash.startsWith('#/online')) {
    sounds.notify();
    toast('Your game is starting!', '', 'good', 15000, { label: 'Play', run: () => { location.hash = '#/game/' + p.id; } });
  }
});

applyTheme();
online.onChange(() => { renderMe(); });
renderMe();
window.addEventListener('hashchange', route);
window.addEventListener('cc-rerender', route);
document.addEventListener('cc-me', renderMe);
online.init().finally(route);
