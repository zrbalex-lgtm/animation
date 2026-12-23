// Online lobby: quick pairing by time control, open games, invite links, challenges, active games
import { h, icon, avatarEl, toast, tcLabel, tcCategory, timeAgo, loading, copyText, modal } from '../ui.js?v=202612232019';
import { TIME_CONTROLS } from './play.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { sounds } from '../sound.js?v=202612232019';

let pref = { tc: [180, 2], rated: true };

export function render(root, params, mode) {
  if (!online.configured) {
    root.append(h('div.card.empty', 'Online play is not set up for this copy of Chess Center.'));
    return;
  }
  // invite links: #/join/<code>
  if (mode === 'join') {
    const code = params[0];
    if (!online.user) {
      root.append(h('div.card.empty', h('h2', 'You are invited to a game!'), h('p.muted', 'Log in or create an account to join.'),
        h('div.row', { style: { justifyContent: 'center', marginTop: '12px' } }, h('a.btn.primary', { href: '#/signup' }, 'Create account'), h('a.btn', { href: '#/login' }, 'Log in'))));
      sessionStorage.setItem('cc-after-login', '#/join/' + code);
      return;
    }
    root.append(loading('Joining the game…'));
    online.call('join_game', { code }).then((r) => { location.hash = '#/game/' + r.id; })
      .catch((e) => { root.innerHTML = ''; root.append(h('div.card.empty', e.message)); });
    return;
  }
  if (!online.user) {
    const after = sessionStorage.getItem('cc-after-login');
    root.append(h('div.page-head', h('div', h('h1', 'Play online'), h('p', 'Real opponents, live games and an online rating.'))),
      h('div.card.empty', h('h2', 'Log in to play online'), h('p.muted', 'Your online rating starts at 1200 and settles after 20 rated games.'),
        h('div.row', { style: { justifyContent: 'center', marginTop: '12px' } }, h('a.btn.primary', { href: '#/signup' }, 'Create account'), h('a.btn', { href: '#/login' }, 'Log in'))));
    if (after) sessionStorage.removeItem('cc-after-login');
    return;
  }
  const after = sessionStorage.getItem('cc-after-login');
  if (after) { sessionStorage.removeItem('cc-after-login'); location.hash = after; return; }

  let seeking = false, seekTimer = null, alive = true;
  const stats = h('span.faint');
  root.append(h('div.page-head', h('div', h('h1', 'Play online'), h('p', 'Pick a time control to find an opponent near your rating.')), stats));

  const layout = h('div.game');
  const left = h('div.stack', { style: { gap: '16px' } });
  const right = h('div.side-panel');
  layout.append(left, right);
  root.append(layout);

  // --- quick pairing ---
  const quick = h('div.card');
  const drawQuick = () => {
    quick.innerHTML = '';
    if (seeking) {
      quick.append(h('div.searching', h('div.spinner'), h('h3', `Looking for a ${tcLabel(...pref.tc)} ${pref.rated ? 'rated' : 'casual'} game…`),
        h('p.muted', h('span#seekRange', 'Searching players near ' + online.user.rating)),
        h('button.btn', { onclick: stopSeek }, 'Cancel')));
      return;
    }
    quick.append(h('div.card-head', h('h3', 'Quick pairing'),
      h('div.seg', [[true, 'Rated'], [false, 'Casual']].map(([v, l]) => h('button' + (pref.rated === v ? '.on' : ''), { onclick: () => { pref.rated = v; drawQuick(); } }, l)))),
    h('div.tc-grid', TIME_CONTROLS.filter(([b]) => b > 0).map((tc) => h('button.tc', { onclick: () => startSeek(tc) },
      h('b', tcLabel(...tc)), h('span', tcCategory(...tc))))));
  };
  async function startSeek(tc) {
    pref.tc = tc;
    seeking = true;
    drawQuick();
    const tick = async () => {
      if (!seeking || !alive) return;
      try {
        const r = await online.call('seek', { base: tc[0], inc: tc[1], rated: pref.rated });
        if (!seeking) return;
        if (r.game_id) { seeking = false; sounds.start(); location.hash = '#/game/' + r.game_id; return; }
        const el = document.getElementById('seekRange');
        if (el) el.textContent = `Searching players rated ${online.user.rating - r.range}–${online.user.rating + r.range}`;
      } catch (e) {
        toast('Pairing problem', e.message, 'bad');
        stopSeek();
        return;
      }
      seekTimer = setTimeout(tick, 3000);
    };
    tick();
  }
  function stopSeek() {
    seeking = false;
    clearTimeout(seekTimer);
    online.call('cancel_seek').catch(() => {});
    drawQuick();
  }
  drawQuick();
  left.append(quick);

  // --- create a game / invite ---
  left.append(h('div.card', h('div.card-head', h('h3', 'Custom game'), null),
    h('p.muted', 'Open a game in the lobby, or get an invite link to send to a friend.'),
    h('div.row.wrap', { style: { marginTop: '10px' } },
      h('button.btn.primary', { onclick: () => createDialog(false) }, icon('swords'), 'Create game'),
      h('button.btn', { onclick: () => createDialog(true) }, icon('link'), 'Invite a friend'),
      h('button.btn', { onclick: joinByCode }, 'Join with code'),
      h('a.btn.ghost', { href: '#/players' }, icon('users'), 'Challenge a player'))));

  const openCard = h('div.card');
  left.append(openCard);
  const activeCard = h('div.card');
  const challengeCard = h('div.card');
  right.append(activeCard, challengeCard);

  async function refresh() {
    try {
      const r = await online.call('lobby');
      if (!alive) return;
      stats.textContent = `${r.playing} game${r.playing === 1 ? '' : 's'} in progress · ${r.seeking} looking for a game`;
      openCard.innerHTML = '';
      openCard.append(h('div.card-head', h('h3', 'Open games'), h('button.btn.sm.ghost', { onclick: refresh }, 'Refresh')));
      if (!r.open.length) openCard.append(h('div.empty', 'No open games right now — create one!'));
      else openCard.append(h('div.list', r.open.map((g) => {
        const mine = g.creator.id === online.user.id;
        const color = g.white_id ? 'w' : 'b';
        return h('div.item',
          avatarEl(g.creator.avatar, 'sm'),
          h('div.grow', h('b', g.creator.username), ' ', h('span.faint', g.creator.rating),
            h('div.sub', `${tcLabel(g.base, g.inc)} · ${g.rated ? 'rated' : 'casual'} · creator plays ${color === 'w' ? 'white' : 'black'} · ${timeAgo(new Date(g.created_at).getTime())}`)),
          mine ? h('button.btn.sm.danger', { onclick: () => online.call('abort', { id: g.id }).then(refresh) }, 'Cancel')
            : h('button.btn.sm.primary', { onclick: () => join(g.id) }, 'Join'));
      })));
      activeCard.innerHTML = '';
      activeCard.append(h('h3', { style: { marginBottom: '8px' } }, 'Your games'));
      if (!r.active.length) activeCard.append(h('div.empty', 'No games in progress.'));
      else activeCard.append(h('div.list', r.active.map((g) => {
        const white = g.white_id === online.user.id;
        const opp = white ? g.black : g.white;
        const myTurn = g.status === 'active' && (g.fen.split(' ')[1] === 'w') === white;
        return h('a.item.click', { href: '#/game/' + g.id },
          opp ? avatarEl(opp.avatar, 'sm') : h('div.spinner', { style: { width: '24px', height: '24px' } }),
          h('div.grow', h('b', opp ? opp.username : 'Waiting for opponent'), h('div.sub', `${tcLabel(g.base, g.inc)}${g.private ? ' · invite ' + g.invite_code : ''}`)),
          g.status === 'active' ? h('span.pill' + (myTurn ? '.accent' : ''), myTurn ? 'Your move' : 'Their move') : h('span.pill', 'Open'));
      })));
    } catch (e) {
      openCard.replaceChildren(h('div.empty', e.message));
    }
  }
  function drawChallenges() {
    challengeCard.innerHTML = '';
    challengeCard.append(h('h3', { style: { marginBottom: '8px' } }, 'Challenges'));
    const list = online.pendingChallenges.filter((c) => c.status === 'pending');
    if (!list.length) { challengeCard.append(h('div.empty', 'No pending challenges.')); return; }
    challengeCard.append(h('div.list', list.map((c) => {
      const incoming = c.to_id === online.user.id;
      const other = incoming ? c.from_user : c.to_user;
      return h('div.item', avatarEl(other.avatar, 'sm'),
        h('div.grow', h('b', incoming ? `${other.username} challenges you` : `You challenged ${other.username}`),
          h('div.sub', `${tcLabel(c.base, c.inc)} · ${c.rated ? 'rated' : 'casual'} · ${other.rating}`)),
        incoming ? h('div.row', { style: { gap: '6px' } },
          h('button.btn.sm.primary', { onclick: () => respond(c.id, true) }, 'Accept'),
          h('button.btn.sm', { onclick: () => respond(c.id, false) }, 'Decline'))
          : h('button.btn.sm.ghost', { onclick: () => online.call('challenge_cancel', { id: c.id }).then(() => online.loadChallenges()) }, 'Cancel'));
    })));
  }
  async function respond(id, accept) {
    try {
      const r = await online.call('challenge_respond', { id, accept });
      if (r.game_id) location.hash = '#/game/' + r.game_id;
      else online.loadChallenges();
    } catch (e) { toast('Challenge', e.message, 'bad'); online.loadChallenges(); }
  }
  async function join(id) {
    try { const r = await online.call('join_game', { id }); location.hash = '#/game/' + r.id; } catch (e) { toast('Could not join', e.message, 'bad'); refresh(); }
  }
  async function joinByCode() {
    const input = h('input', { placeholder: 'ABC123', maxlength: 6, style: { textTransform: 'uppercase', letterSpacing: '3px', fontSize: '20px' } });
    const v = await modal({ title: 'Join with a code', body: h('div', h('p.muted', 'Enter the 6-letter code your friend sent you.'), input),
      actions: [{ label: 'Cancel', value: false }, { label: 'Join', value: true, primary: true }] });
    if (!v || !input.value.trim()) return;
    try { const r = await online.call('join_game', { code: input.value.trim() }); location.hash = '#/game/' + r.id; } catch (e) { toast('Could not join', e.message, 'bad'); }
  }
  async function createDialog(isPrivate) {
    const s = { tc: pref.tc, rated: pref.rated, color: 'random' };
    const body = h('div');
    const draw = () => body.replaceChildren(
      h('h4', 'Time control'),
      h('div.tc-grid', { style: { margin: '8px 0 14px' } }, TIME_CONTROLS.map((tc) => h('button.tc' + (tc[0] === s.tc[0] && tc[1] === s.tc[1] ? '.on' : ''), { onclick: () => { s.tc = tc; draw(); } }, h('b', tcLabel(...tc)), h('span', tcCategory(...tc))))),
      h('div.toggle-row', h('b', 'Mode'), h('div.seg', [[true, 'Rated'], [false, 'Casual']].map(([v, l]) => h('button' + (s.rated === v ? '.on' : ''), { onclick: () => { s.rated = v; draw(); } }, l)))),
      h('div.toggle-row', h('b', 'Your color'), h('div.seg', [['w', 'White'], ['random', 'Random'], ['b', 'Black']].map(([v, l]) => h('button' + (s.color === v ? '.on' : ''), { onclick: () => { s.color = v; draw(); } }, l)))));
    draw();
    const ok = await modal({ title: isPrivate ? 'Invite a friend' : 'Create a game', body, actions: [{ label: 'Cancel', value: false }, { label: 'Create', value: true, primary: true }] });
    if (!ok) return;
    try {
      const r = await online.call('create_game', { base: s.tc[0], inc: s.tc[1], rated: s.rated, color: s.color, private: isPrivate });
      if (isPrivate) {
        const link = location.href.split('#')[0] + '#/join/' + r.code;
        await modal({ title: 'Send this to your friend', body: h('div', h('p.muted', 'Share the link, or tell them the code:'), h('div.code-box', r.code),
          h('div.row', { style: { marginTop: '12px' } }, h('input', { value: link, readonly: true, onclick: (e) => e.target.select() }),
            h('button.btn', { onclick: () => { copyText(link); toast('Link copied', '', 'good'); } }, 'Copy'))),
          actions: [{ label: 'Go to game', value: true, primary: true }] });
      }
      location.hash = '#/game/' + r.id;
    } catch (e) { toast('Could not create the game', e.message, 'bad'); }
  }

  refresh();
  drawChallenges();
  const offNotify = online.onNotify((type, p) => {
    if (type === 'challenges') drawChallenges();
    if (type === 'game_start' && p && p.id && !seeking) refresh();
    if (type === 'game_start' && p && p.id && seeking) { seeking = false; clearTimeout(seekTimer); location.hash = '#/game/' + p.id; }
  });
  const poll = setInterval(refresh, 15000);
  return () => {
    alive = false;
    clearInterval(poll);
    offNotify();
    if (seeking) { seeking = false; clearTimeout(seekTimer); online.call('cancel_seek').catch(() => {}); }
  };
}
