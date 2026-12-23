// Small DOM helpers, toasts, modals, avatars, charts and formatting
import { settings } from './store.js?v=202612232019';

// h('div.card#id', { onclick, style: {...}, dataset: {...} }, ...children)
export function h(sel, attrs, ...kids) {
  const m = sel.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement((m && m[1]) || 'div');
  if (m && m[2]) for (const part of m[2].match(/[.#][\w-]+/g)) {
    if (part[0] === '.') el.classList.add(part.slice(1));
    else el.id = part.slice(1);
  }
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    kids.unshift(attrs);
    attrs = null;
  }
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv);
      }
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'class') el.className = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
export const icon = (name) => h('i.ic.ic-' + name);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// --- toasts ---
export function toast(title, text = '', kind = '', ms = 3800, action = null) {
  const box = document.getElementById('toasts');
  const t = h('div.toast' + (kind ? '.' + kind : ''), h('div.t-ic'), h('div.t-body', h('b', title), text ? h('span', text) : null));
  if (action) t.appendChild(h('button.btn.sm', { onclick: () => { action.run(); close(); } }, action.label));
  box.appendChild(t);
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 260); };
  if (ms) setTimeout(close, ms);
  return close;
}

// --- modal: resolves with the clicked action's value (or null when dismissed) ---
export function modal({ title, body, actions = [{ label: 'OK', value: true, primary: true }], dismissable = true }) {
  const wrap = document.getElementById('modalWrap');
  const box = document.getElementById('modal');
  return new Promise((resolve) => {
    const done = (v) => {
      wrap.hidden = true;
      box.innerHTML = '';
      wrap.onclick = null;
      document.removeEventListener('keydown', onKey);
      resolve(v);
    };
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) done(null); };
    box.innerHTML = '';
    box.append(h('h2', title));
    if (body) box.append(typeof body === 'string' ? h('p.muted', body) : body);
    box.append(h('div.actions', actions.map((a) => h('button.btn' + (a.primary ? '.primary' : '') + (a.danger ? '.danger' : ''), {
      onclick: async () => {
        if (a.validate && !(await a.validate())) return;
        done(typeof a.value === 'function' ? a.value() : a.value);
      },
    }, a.label))));
    wrap.hidden = false;
    wrap.onclick = (e) => { if (e.target === wrap && dismissable) done(null); };
    document.addEventListener('keydown', onKey);
  });
}
export const confirmBox = (title, text, ok = 'Confirm', danger = false) =>
  modal({ title, body: text, actions: [{ label: 'Cancel', value: false }, { label: ok, value: true, primary: !danger, danger }] });

// --- avatars: "wN:#8b6cff" = piece + background color ---
export const AVATAR_PIECES = ['wN', 'wK', 'wQ', 'wB', 'wR', 'wP', 'bN', 'bK', 'bQ', 'bB', 'bR', 'bP'];
export const AVATAR_COLORS = ['#8b6cff', '#3fb8ff', '#3ddc97', '#ffbf47', '#ff5d6c', '#ff7ac6', '#25c4c4', '#a3a3a3', '#f08c3a', '#4a63ff'];
export function avatarEl(avatar, size = '') {
  const [piece, color] = (avatar || 'wN:#8b6cff').split(':');
  return h('div.avatar' + (size ? '.' + size : ''), { style: { background: color || '#8b6cff' } },
    h('img', { src: pieceUrl(AVATAR_PIECES.includes(piece) ? piece : 'wN'), alt: '' }));
}
export const pieceUrl = (code, set = settings.pieceSet) => `pieces/${set}/${code}.svg`;

// --- formatting ---
export function fmtClock(ms) {
  ms = Math.max(0, ms);
  if (ms < 10000) return (ms / 1000).toFixed(1);
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`;
}
export function timeAgo(t) {
  const d = (Date.now() - new Date(t).getTime()) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return Math.floor(d / 60) + ' min ago';
  if (d < 86400) return Math.floor(d / 3600) + ' h ago';
  if (d < 86400 * 30) return Math.floor(d / 86400) + ' d ago';
  return new Date(t).toLocaleDateString();
}
export const fmtDelta = (d) => d === null || d === undefined ? '' : (d > 0 ? '+' + d : d < 0 ? String(d) : '±0');
export const deltaEl = (d) => d === null || d === undefined ? null : h('span.delta.' + (d > 0 ? 'up' : d < 0 ? 'down' : 'eq'), fmtDelta(d));
export const tcLabel = (base, inc) => base === 0 ? 'Unlimited' : `${base >= 60 ? base / 60 : base + 's'}+${inc}`;
export function tcCategory(base, inc) {
  if (!base) return 'Casual';
  const est = base + inc * 40;
  return est < 180 ? 'Bullet' : est < 480 ? 'Blitz' : est < 1500 ? 'Rapid' : 'Classical';
}

export const loading = (text = 'Loading…') => h('div.loading', h('div.spinner'), h('span', text));

// --- rating chart (SVG line) ---
export function chart(points, { height = 180 } = {}) {
  const W = 600, H = height, P = 30;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'chart');
  svg.setAttribute('preserveAspectRatio', 'none');
  if (points.length < 2) {
    svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">Play a few more games to see your progress</text>`;
    return svg;
  }
  const ys = points.map((p) => p.v);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (hi - lo < 40) { lo -= 20; hi += 20; }
  const x = (i) => P + (i / (points.length - 1)) * (W - P - 8);
  const y = (v) => 10 + (1 - (v - lo) / (hi - lo)) * (H - 30);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const area = `${d}L${x(points.length - 1)},${H - 20}L${x(0)},${H - 20}Z`;
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v));
  svg.innerHTML = `<defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b6cff" stop-opacity=".35"/><stop offset="1" stop-color="#8b6cff" stop-opacity="0"/></linearGradient></defs>` +
    ticks.map((t) => `<line class="grid" x1="${P}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="2" y="${y(t) + 4}">${t}</text>`).join('') +
    `<path class="area" d="${area}"/><path class="line" d="${d}" vector-effect="non-scaling-stroke"/>`;
  return svg;
}

export function copyText(text) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text).then(() => true, () => false);
  const ta = h('textarea', { style: { position: 'fixed', opacity: 0 } });
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return Promise.resolve(ok);
}
