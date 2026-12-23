// Settings: appearance, board, pieces, gameplay options, account and credits
import { h, toast, avatarEl, AVATAR_PIECES, AVATAR_COLORS, confirmBox } from '../ui.js?v=202612232019';
import { settings, saveSettings, applyTheme, BOARD_THEMES, PIECE_SETS, local, saveLocal, botRating, saveBotRating } from '../store.js?v=202612232019';
import { online } from '../online.js?v=202612232019';
import { sounds } from '../sound.js?v=202612232019';

export function render(root) {
  const set = (k, v) => { settings[k] = v; saveSettings(); applyTheme(); };
  const toggle = (key, label, sub) => h('div.toggle-row', h('div', h('b', label), sub ? h('div.faint', sub) : null),
    h('label.switch', h('input', { type: 'checkbox', checked: !!settings[key], onchange: (e) => { set(key, e.target.checked); if (key === 'sound' && e.target.checked) sounds.move(); } }), h('i')));

  root.append(h('div.page-head', h('div', h('h1', 'Settings'), h('p', 'Saved in this browser.'))));
  const grid = h('div.grid', { style: { gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' } });

  // Appearance
  const themeSeg = h('div.seg', [['dark', 'Dark'], ['light', 'Light']].map(([v, l]) =>
    h('button' + (settings.theme === v ? '.on' : ''), { onclick: (e) => { set('theme', v); themeSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, l)));
  const boards = h('div.board-themes.row.wrap');
  const drawBoards = () => boards.replaceChildren(...Object.entries(BOARD_THEMES).map(([k, [l, d, name]]) =>
    h('div', { style: { textAlign: 'center' } },
      h('div.swatch' + (settings.boardTheme === k ? '.on' : ''), { title: name, onclick: () => { set('boardTheme', k); drawBoards(); } },
        h('i', { style: { background: l } }), h('i', { style: { background: d } }), h('i', { style: { background: d } }), h('i', { style: { background: l } })),
      h('div.faint', { style: { fontSize: '11px' } }, name))));
  drawBoards();
  const pieces = h('div.piece-sets');
  const drawPieces = () => pieces.replaceChildren(...Object.entries(PIECE_SETS).map(([k, name]) =>
    h('button' + (settings.pieceSet === k ? '.on' : ''), { onclick: () => { set('pieceSet', k); drawPieces(); } },
      h('div.row', { style: { gap: '0' } }, h('img', { src: `pieces/${k}/wN.svg`, alt: '' }), h('img', { src: `pieces/${k}/bQ.svg`, alt: '' })), name)));
  drawPieces();
  grid.append(h('div.card', h('h3', 'Appearance'), h('div.toggle-row', h('b', 'Theme'), themeSeg),
    h('h4', { style: { margin: '14px 0 8px' } }, 'Board'), boards,
    h('h4', { style: { margin: '14px 0 8px' } }, 'Pieces'), pieces));

  // Gameplay
  grid.append(h('div.card', h('h3', 'Gameplay'),
    toggle('sound', 'Sounds'),
    toggle('animate', 'Animate pieces'),
    toggle('coords', 'Board coordinates'),
    toggle('showLegal', 'Show legal moves'),
    toggle('premoves', 'Premoves', 'Plan your next move while the opponent is thinking'),
    toggle('autoQueen', 'Always promote to queen'),
    toggle('confirmResign', 'Confirm before resigning')));

  // Profile / account
  const acc = h('div.card');
  const drawAccount = () => {
    acc.innerHTML = '';
    acc.append(h('h3', 'Profile'));
    const me = online.user;
    const avatar = me ? me.avatar : local.avatar;
    const [piece, color] = avatar.split(':');
    const saveAvatar = async (a) => {
      if (me) {
        try { await online.call('update_profile', { avatar: a }); me.avatar = a; } catch (e) { toast('Could not save', e.message, 'bad'); return; }
      } else { local.avatar = a; saveLocal(); }
      drawAccount();
      document.dispatchEvent(new Event('cc-me'));
    };
    acc.append(h('div.row', { style: { margin: '10px 0', alignItems: 'flex-start', gap: '16px' } }, avatarEl(avatar, 'lg'),
      h('div.avatar-pick',
        h('div.row.wrap', AVATAR_PIECES.map((p) => h('button.av-opt' + (p === piece ? '.on' : ''), { onclick: () => saveAvatar(p + ':' + color) }, avatarEl(p + ':' + color, 'sm')))),
        h('div.row.wrap', { style: { marginTop: '8px' } }, AVATAR_COLORS.map((c) => h('button.swatch' + (c === color ? '.on' : ''), { style: { background: c }, onclick: () => saveAvatar(piece + ':' + c) }))))));
    if (me) {
      acc.append(h('div.toggle-row', h('div', h('b', me.username), h('div.faint', 'Online account')), h('button.btn.sm', { onclick: () => online.logout() }, 'Log out')));
    } else {
      const nameIn = h('input', { value: local.name, maxlength: 20, onchange: (e) => { local.name = e.target.value.trim().slice(0, 20) || 'Guest'; saveLocal(); document.dispatchEvent(new Event('cc-me')); } });
      acc.append(h('label.field', h('span', 'Name (shown in bot games)'), nameIn));
      if (online.configured) acc.append(h('div.row', { style: { marginTop: '12px' } }, h('a.btn.primary', { href: '#/signup' }, 'Create account'), h('a.btn', { href: '#/login' }, 'Log in')));
    }
    acc.append(h('div.toggle-row', { style: { marginTop: '8px' } }, h('div', h('b', 'Reset bot rating'), h('div.faint', `Now ${botRating.rating} after ${botRating.games} games`)),
      h('button.btn.sm.danger', { onclick: async () => {
        if (!(await confirmBox('Reset bot rating?', 'Your bot rating goes back to 800. Game history is kept.', 'Reset', true))) return;
        Object.assign(botRating, { rating: 800, games: 0, wins: 0, losses: 0, draws: 0, best: 800, history: [] });
        saveBotRating();
        drawAccount();
      } }, 'Reset')));
  };
  drawAccount();
  const off = online.onChange(drawAccount);
  grid.append(acc);

  grid.append(h('div.card', h('h3', 'Credits'), h('div.credits',
    h('p', 'Engine: ', h('a', { href: 'https://stockfishchess.org', target: '_blank' }, 'Stockfish 17.1'), ' (GPLv3), WebAssembly build by ', h('a', { href: 'https://github.com/nmrugg/stockfish.js', target: '_blank' }, 'nmrugg/stockfish.js'), '.'),
    h('p', 'Rules: ', h('a', { href: 'https://github.com/jhlywa/chess.js', target: '_blank' }, 'chess.js'), ' (BSD-2). Puzzles: ', h('a', { href: 'https://lichess.org/training', target: '_blank' }, 'Lichess puzzle database'), ' (CC0) plus a set generated with Stockfish.'),
    h('p', 'Piece sets from ', h('a', { href: 'https://github.com/lichess-org/lila', target: '_blank' }, 'lichess'), ': Classic (cburnett, GPLv2+), Merida (Armando Marroquin, GPLv2+), Maestro (sadsnake1, CC BY-NC-SA 4.0), Fantasy (Maurizio Monge, MIT), Chessnut (Alexis Luengas, Apache 2.0).'),
    h('p', 'Online play: Supabase.'),
    h('p', 'Version ' + ((document.querySelector('meta[name="cc-version"]') || {}).content || 'dev')))));
  root.append(grid);
  return off;
}
