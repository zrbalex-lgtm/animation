// Find players by username
import { h, icon, avatarEl, loading, timeAgo } from '../ui.js?v=202612232019';
import { online } from '../online.js?v=202612232019';

export function render(root) {
  root.append(h('div.page-head', h('div', h('h1', 'Players'), h('p', 'Search by username, open a profile and send a challenge.'))));
  if (!online.configured) { root.append(h('div.card.empty', 'Online features are not available.')); return; }
  const input = h('input', { placeholder: 'Search username…', autofocus: true, maxlength: 20 });
  const list = h('div');
  root.append(h('div.card', h('div.row', icon('search'), input)), h('div', { style: { height: '16px' } }), list);
  let timer = null, n = 0;
  async function search() {
    const my = ++n;
    list.replaceChildren(loading());
    try {
      const r = await online.call('search', { q: input.value.trim() });
      if (my !== n) return;
      list.innerHTML = '';
      if (!r.players.length) { list.append(h('div.card.empty', 'No players found.')); return; }
      list.append(h('div.card', h('div.list', r.players.map((p) => h('a.item.click', { href: '#/u/' + p.username },
        avatarEl(p.avatar),
        h('div.grow', h('b', p.username), online.user && p.id === online.user.id ? h('span.pill', { style: { marginLeft: '6px' } }, 'you') : null,
          h('div.sub', `${p.wins}W ${p.draws}D ${p.losses}L · seen ${timeAgo(new Date(p.last_seen).getTime())}`)),
        h('div', { style: { textAlign: 'right' } }, h('b', p.rating + (p.rated_games < 20 ? '?' : '')), h('div.sub', 'puzzles ' + p.puzzle_rating)))))));
    } catch (e) {
      list.replaceChildren(h('div.card.empty', e.message));
    }
  }
  input.oninput = () => { clearTimeout(timer); timer = setTimeout(search, 250); };
  search();
  return () => clearTimeout(timer);
}
