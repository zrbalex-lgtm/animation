// Login and sign-up on one card with a "Log in | Create account" switch
// (username + password; the server makes sure usernames are unique)
import { h, toast, avatarEl, AVATAR_PIECES, AVATAR_COLORS } from '../ui.js?v=202612232019';
import { online } from '../online.js?v=202612232019';

export function render(root, params, mode) {
  if (!online.configured) {
    root.append(h('div.card.empty', 'Online accounts are not set up for this copy of Chess Center.'));
    return;
  }
  if (online.user) { location.hash = '#/u/' + online.user.username; return; }
  // the router passes the matched route ("login" or "signup") as the first parameter
  let signup = (mode || params[0]) === 'signup';
  let avatar = AVATAR_PIECES[Math.floor(Math.random() * 6)] + ':' + AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
  // inputs live outside draw() so typed text survives switching between the two modes
  const user = h('input', { placeholder: 'Username', autocomplete: 'username', maxlength: 20 });
  const pass = h('input', { type: 'password', placeholder: 'Password' });
  const pass2 = h('input', { type: 'password', placeholder: 'Repeat password', autocomplete: 'new-password' });
  const err = h('div.bad', { style: { minHeight: '20px', fontSize: '14px' } });
  const wrap = h('div.auth-wrap');
  root.append(wrap);

  function setMode(s) {
    signup = s;
    err.textContent = '';
    // keep the address in sync without re-rendering the page
    history.replaceState(null, '', '#/' + (s ? 'signup' : 'login'));
    draw();
  }

  function draw() {
    pass.autocomplete = signup ? 'new-password' : 'current-password';
    const avatarPreview = h('div');
    const avatarPicker = h('div.avatar-pick');
    const drawAvatars = () => {
      avatarPreview.replaceChildren(avatarEl(avatar, 'lg'));
      const [piece, color] = avatar.split(':');
      avatarPicker.replaceChildren(
        h('div.row.wrap', AVATAR_PIECES.map((p) => h('button.av-opt' + (p === piece ? '.on' : ''), { type: 'button', onclick: () => { avatar = p + ':' + color; drawAvatars(); } }, avatarEl(p + ':' + color, 'sm')))),
        h('div.row.wrap', { style: { marginTop: '8px' } }, AVATAR_COLORS.map((c) => h('button.swatch' + (c === color ? '.on' : ''), { type: 'button', style: { background: c }, onclick: () => { avatar = piece + ':' + c; drawAvatars(); } }))));
    };
    const btn = h('button.btn.primary.block', { type: 'submit' }, signup ? 'Create account' : 'Log in');
    const form = h('form.card.auth-card', {
      onsubmit: async (e) => {
        e.preventDefault();
        err.textContent = '';
        const u = user.value.trim();
        if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) { err.textContent = 'Username: 3–20 letters, digits or _'; return; }
        if (pass.value.length < 6) { err.textContent = 'Password: at least 6 characters'; return; }
        if (signup && pass.value !== pass2.value) { err.textContent = 'Passwords do not match'; return; }
        btn.disabled = true;
        btn.textContent = signup ? 'Creating account…' : 'Logging in…';
        try {
          if (signup) {
            await online.signup(u, pass.value);
            await online.call('update_profile', { avatar }).catch(() => {});
            await online.refreshMe();
            toast('Welcome, ' + u + '!', 'Your online rating starts at 1200 (provisional).', 'good');
          } else {
            await online.login(u, pass.value);
            toast('Welcome back, ' + online.user.username, '', 'good');
          }
          location.hash = '#/online';
        } catch (ex) {
          err.replaceChildren(ex.message);
          // a failed login is usually a missing account: offer to create it with the same name
          if (!signup && /wrong username or password/i.test(ex.message)) {
            err.append(h('div', { style: { marginTop: '6px' } }, 'No account yet? ',
              h('a', { href: '#/signup', style: { color: 'var(--accent)', fontWeight: '700' }, onclick: (ev) => { ev.preventDefault(); setMode(true); } }, `Create "${u}"`)));
          }
        } finally {
          btn.disabled = false;
          btn.textContent = signup ? 'Create account' : 'Log in';
        }
      },
    },
    h('div.seg.auth-tabs',
      h('button' + (!signup ? '.on' : ''), { type: 'button', onclick: () => setMode(false) }, 'Log in'),
      h('button' + (signup ? '.on' : ''), { type: 'button', onclick: () => setMode(true) }, 'Create account')),
    h('h1', signup ? 'Create your account' : 'Log in'),
    h('p.muted', signup ? 'Pick a username and password — no email needed. Then play online, challenge friends and keep your ratings.' : 'Log in to play online, challenge friends and keep your puzzle rating.'),
    signup ? h('div.row', { style: { gap: '16px', alignItems: 'flex-start' } }, avatarPreview, avatarPicker) : null,
    h('label.field', h('span', 'Username'), user),
    h('label.field', h('span', 'Password'), pass),
    signup ? h('label.field', h('span', 'Repeat password'), pass2) : null,
    err, btn,
    signup ? h('p.faint', { style: { fontSize: '12px' } }, 'There is no password recovery — keep your password somewhere safe.') : null);
    if (signup) drawAvatars();
    wrap.replaceChildren(form);
    setTimeout(() => (user.value ? pass : user).focus(), 30);
  }
  draw();
}
