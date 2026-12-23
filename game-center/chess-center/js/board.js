// Interactive chessboard: renders a FEN, animates piece moves (diffing positions), handles
// drag-and-drop and click-click moves, legal-move dots, promotion choice, highlights, arrows.
import { settings } from './store.js?v=202612232019';
import { pieceUrl } from './ui.js?v=202612232019';

const FILES = 'abcdefgh';
const NAMES = { p: 'P', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

// FEN placement -> { square: 'wP' }
export function fenToMap(fen) {
  const map = {};
  const rows = fen.split(' ')[0].split('/');
  rows.forEach((row, ri) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else {
        const color = ch === ch.toUpperCase() ? 'w' : 'b';
        map[FILES[f] + (8 - ri)] = color + NAMES[ch.toLowerCase()];
        f++;
      }
    }
  });
  return map;
}

let pieceIds = 0;

export class Board {
  constructor(container, opts = {}) {
    // premovable: the player's color while waiting for the opponent; onPremove(from, to, promo) or onPremove(null) to cancel
    this.opts = { orientation: 'w', movable: null, premovable: null, dests: () => [], onMove: () => {}, onPremove: null, coords: settings.coords, ...opts };
    this.premoveMode = false;
    this.orientation = this.opts.orientation;
    this.pieces = new Map(); // square -> { el, code, id }
    this.selected = null;
    this.marks = {}; // class name -> [squares]
    this.turn = 'w';
    this.wrap = document.createElement('div');
    this.wrap.className = 'board-wrap';
    this.boardEl = document.createElement('div');
    this.boardEl.className = 'board';
    this.piecesEl = document.createElement('div');
    this.piecesEl.className = 'pieces';
    this.overlay = document.createElement('div');
    this.overlay.className = 'board-overlay';
    this.wrap.append(this.boardEl, this.piecesEl, this.overlay);
    container.appendChild(this.wrap);
    this.buildSquares();
    this.bindPointer();
    if (this.opts.fen) this.setPosition(this.opts.fen, { animate: false });
  }

  // --- geometry ---
  squareAt(row, col) {
    return this.orientation === 'w' ? FILES[col] + (8 - row) : FILES[7 - col] + (row + 1);
  }
  rowCol(square) {
    const f = FILES.indexOf(square[0]), r = Number(square[1]);
    return this.orientation === 'w' ? [8 - r, f] : [r - 1, 7 - f];
  }
  squareFromPoint(x, y) {
    const rect = this.wrap.getBoundingClientRect();
    const col = Math.floor(((x - rect.left) / rect.width) * 8);
    const row = Math.floor(((y - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return this.squareAt(row, col);
  }

  buildSquares() {
    this.boardEl.innerHTML = '';
    this.sqEls = {};
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const s = this.squareAt(row, col);
        const el = document.createElement('div');
        const light = (FILES.indexOf(s[0]) + Number(s[1])) % 2 === 1;
        el.className = 'sq ' + (light ? 'l' : 'd');
        el.dataset.sq = s;
        if (this.opts.coords) {
          if (col === 0) el.insertAdjacentHTML('beforeend', `<span class="coord rank">${s[1]}</span>`);
          if (row === 7) el.insertAdjacentHTML('beforeend', `<span class="coord file">${s[0]}</span>`);
        }
        this.boardEl.appendChild(el);
        this.sqEls[s] = el;
      }
    }
    this.renderMarks();
  }

  placeEl(el, square) {
    const [row, col] = this.rowCol(square);
    el.style.transform = `translate(${col * 100}%, ${row * 100}%)`;
  }

  // --- position ---
  // opts: { animate, last: [from, to], check: square }
  setPosition(fen, opts = {}) {
    const animate = opts.animate !== false && settings.animate;
    this.fen = fen;
    this.turn = fen.split(' ')[1] || 'w';
    const next = fenToMap(fen);
    const old = new Map(this.pieces);
    const result = new Map();
    // 1. pieces that stay
    for (const [s, code] of Object.entries(next)) {
      const p = old.get(s);
      if (p && p.code === code) {
        result.set(s, p);
        old.delete(s);
        delete next[s];
      }
    }
    // 2. moved pieces: nearest old piece of the same kind
    for (const [s, code] of Object.entries(next)) {
      let best = null, bestD = 99;
      const [r1, c1] = this.rowCol(s);
      for (const [os, p] of old) {
        if (p.code !== code) continue;
        const [r2, c2] = this.rowCol(os);
        const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
        if (d < bestD) { bestD = d; best = os; }
      }
      if (best) {
        const p = old.get(best);
        old.delete(best);
        p.el.style.transition = animate ? '' : 'none';
        this.placeEl(p.el, s);
        if (!animate) { void p.el.offsetWidth; p.el.style.transition = ''; }
        result.set(s, p);
        delete next[s];
      }
    }
    // 3. new pieces
    for (const [s, code] of Object.entries(next)) {
      const el = document.createElement('div');
      el.className = 'piece';
      el.style.backgroundImage = `url(${pieceUrl(code)})`;
      el.style.transition = 'none';
      this.placeEl(el, s);
      this.piecesEl.appendChild(el);
      void el.offsetWidth;
      el.style.transition = '';
      result.set(s, { el, code, id: ++pieceIds });
    }
    // 4. captured / removed pieces
    for (const p of old.values()) {
      if (animate) {
        p.el.classList.add('fade');
        setTimeout(() => p.el.remove(), 220);
      } else p.el.remove();
    }
    this.pieces = result;
    if (opts.last !== undefined) this.marks.last = opts.last || [];
    if (opts.check !== undefined) this.marks.check = opts.check ? [opts.check] : [];
    this.deselect();
  }

  // Redraws piece images (piece set changed)
  refreshPieces() {
    for (const p of this.pieces.values()) p.el.style.backgroundImage = `url(${pieceUrl(p.code)})`;
  }

  setOrientation(color) {
    if (color === this.orientation) return;
    this.orientation = color;
    this.buildSquares();
    for (const [s, p] of this.pieces) {
      p.el.style.transition = 'none';
      this.placeEl(p.el, s);
      void p.el.offsetWidth;
      p.el.style.transition = '';
    }
    this.drawArrows();
  }
  flip() { this.setOrientation(this.orientation === 'w' ? 'b' : 'w'); }
  setMovable(color) { this.opts.movable = color; if (!color) this.deselect(); }

  // --- marks (highlights) ---
  mark(name, squares) { this.marks[name] = squares || []; this.renderMarks(); }
  renderMarks() {
    if (!this.sqEls) return;
    for (const el of Object.values(this.sqEls)) {
      el.classList.remove('last', 'check', 'sel', 'hint', 'wrong', 'premove', 'hover');
      el.querySelectorAll('.dot, .ring').forEach((d) => d.remove());
    }
    for (const [name, list] of Object.entries(this.marks)) {
      if (name === 'dests') continue;
      for (const s of list || []) this.sqEls[s] && this.sqEls[s].classList.add(name);
    }
    if (settings.showLegal !== false) {
      for (const s of this.marks.dests || []) {
        const d = document.createElement('div');
        d.className = this.pieces.has(s) ? 'ring' : 'dot';
        this.sqEls[s] && this.sqEls[s].appendChild(d);
      }
    }
  }
  flash(square, cls = 'wrong', ms = 600) {
    this.mark(cls, [square]);
    setTimeout(() => this.mark(cls, []), ms);
  }

  // --- arrows: [{ from, to, color }] ---
  setArrows(list) { this.arrows = list || []; this.drawArrows(); }
  drawArrows() {
    const list = this.arrows || [];
    if (!list.length) { this.overlay.innerHTML = ''; return; }
    const c = (s) => { const [r, cl] = this.rowCol(s); return [cl * 12.5 + 6.25, r * 12.5 + 6.25]; };
    let svg = '<svg viewBox="0 0 100 100"><defs>';
    const colors = [...new Set(list.map((a) => a.color || '#3ddc97'))];
    colors.forEach((col, i) => { svg += `<marker id="ah${i}" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto"><path d="M0,0 L4,2 L0,4 z" fill="${col}"/></marker>`; });
    svg += '</defs>';
    for (const a of list) {
      const [x1, y1] = c(a.from), [x2, y2] = c(a.to);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ex = x2 - ((x2 - x1) / len) * 4, ey = y2 - ((y2 - y1) / len) * 4;
      svg += `<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${a.color || '#3ddc97'}" stroke-width="2.2" stroke-linecap="round" opacity=".85" marker-end="url(#ah${colors.indexOf(a.color || '#3ddc97')})"/>`;
    }
    this.overlay.innerHTML = svg + '</svg>';
  }

  // --- selecting and moving ---
  canMove(square) {
    const p = this.pieces.get(square);
    const mv = this.opts.movable;
    if (!p || !mv) return false;
    const color = p.code[0];
    return (mv === 'both' ? color === this.turn : color === mv && color === this.turn);
  }
  // A premove can be prepared with your own pieces while it's the opponent's turn
  canPremove(square) {
    const p = this.pieces.get(square);
    const pm = this.opts.premovable;
    return !!(p && pm && this.opts.onPremove && p.code[0] === pm && this.turn !== pm);
  }
  select(square) {
    this.selected = square;
    this.marks.sel = [square];
    this.premoveMode = !this.canMove(square) && this.canPremove(square);
    this.marks.dests = this.premoveMode ? this.premoveDests(square) : (this.opts.dests(square) || []);
    this.renderMarks();
  }
  setPremovable(color) { this.opts.premovable = color; if (!color) this.setPremove(null); }
  // Shows (or clears) a queued premove
  setPremove(from, to) {
    this.marks.premove = from ? [from, to] : [];
    this.renderMarks();
  }
  // Squares a piece could reach on a later move: its moves on an empty board (the position will have changed by then)
  premoveDests(square) {
    const p = this.pieces.get(square);
    if (!p) return [];
    const [color, type] = [p.code[0], p.code[1]];
    const f = square.charCodeAt(0) - 97, r = Number(square[1]) - 1;
    const out = [];
    const add = (df, dr) => {
      const nf = f + df, nr = r + dr;
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) return false;
      const sq = String.fromCharCode(97 + nf) + (nr + 1);
      const own = this.pieces.get(sq);
      // a square with your own king never becomes free for your piece
      if (!(own && own.code === color + 'K')) out.push(sq);
      return true;
    };
    const ray = (df, dr) => { for (let i = 1; i < 8; i++) if (!add(df * i, dr * i)) break; };
    if (type === 'N') for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(a, b);
    if (type === 'B' || type === 'Q') for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) ray(a, b);
    if (type === 'R' || type === 'Q') for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ray(a, b);
    if (type === 'K') {
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) add(a, b);
      const home = color === 'w' ? 0 : 7;
      if (r === home && f === 4) { add(2, 0); add(-2, 0); }
    }
    if (type === 'P') {
      const dir = color === 'w' ? 1 : -1;
      add(0, dir);
      if (r === (color === 'w' ? 1 : 6)) add(0, 2 * dir);
      add(1, dir); add(-1, dir);
    }
    return [...new Set(out)];
  }
  deselect() {
    this.selected = null;
    this.marks.sel = [];
    this.marks.dests = [];
    this.renderMarks();
  }

  async tryMove(from, to) {
    const p = this.pieces.get(from);
    if (!p) return;
    if (this.premoveMode) {
      // queue it: the piece stays where it is until the move is really played
      const promo = p.code[1] === 'P' && (to[1] === '8' || to[1] === '1') ? 'q' : undefined;
      this.placeEl(p.el, from);
      this.deselect();
      this.setPremove(from, to);
      this.opts.onPremove(from, to, promo);
      return;
    }
    let promo;
    if (p.code[1] === 'P' && (to[1] === '8' || to[1] === '1')) {
      promo = settings.autoQueen ? 'q' : await this.choosePromotion(to, p.code[0]);
      if (!promo) { this.setPosition(this.fen, { animate: true }); return; }
    }
    // Show the move right away; the game will confirm it with setPosition
    const captured = this.pieces.get(to);
    if (captured && captured !== p) captured.el.remove();
    this.pieces.delete(from);
    this.pieces.set(to, p);
    this.placeEl(p.el, to);
    this.deselect();
    this.opts.onMove(from, to, promo);
  }

  choosePromotion(square, color) {
    return new Promise((resolve) => {
      const [row, col] = this.rowCol(square);
      const box = document.createElement('div');
      box.className = 'promo';
      box.style.left = col * 12.5 + '%';
      const top = row === 0;
      box.style[top ? 'top' : 'bottom'] = '0';
      for (const t of ['q', 'n', 'r', 'b']) {
        const b = document.createElement('button');
        b.style.backgroundImage = `url(${pieceUrl(color + t.toUpperCase())})`;
        b.onclick = (e) => { e.stopPropagation(); box.remove(); resolve(t); };
        b.setAttribute('aria-label', 'Promote to ' + t);
        box.appendChild(b);
      }
      const cancel = (e) => {
        if (box.contains(e.target)) return;
        box.remove();
        document.removeEventListener('pointerdown', cancel, true);
        resolve(null);
      };
      setTimeout(() => document.addEventListener('pointerdown', cancel, true), 0);
      this.wrap.appendChild(box);
    });
  }

  bindPointer() {
    let drag = null;
    const down = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest('.promo')) return;
      const s = this.squareFromPoint(e.clientX, e.clientY);
      if (!s) return;
      // Second click of a click-click move
      if (this.selected && this.selected !== s && (this.marks.dests || []).includes(s)) {
        this.tryMove(this.selected, s);
        return;
      }
      if (this.canMove(s) || this.canPremove(s)) {
        e.preventDefault();
        const wasSelected = this.selected === s;
        this.select(s);
        const p = this.pieces.get(s);
        const rect = this.wrap.getBoundingClientRect();
        drag = { from: s, p, rect, wasSelected, moved: false, startX: e.clientX, startY: e.clientY };
        this.wrap.setPointerCapture && this.wrap.setPointerCapture(e.pointerId);
      } else {
        this.deselect();
        // clicking elsewhere cancels a queued premove
        if ((this.marks.premove || []).length && this.opts.onPremove) { this.setPremove(null); this.opts.onPremove(null); }
      }
    };
    const move = (e) => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 4) return;
      drag.moved = true;
      const { rect, p } = drag;
      const sz = rect.width / 8;
      p.el.classList.add('drag');
      p.el.style.transform = `translate(${e.clientX - rect.left - sz / 2}px, ${e.clientY - rect.top - sz / 2}px)`;
      const over = this.squareFromPoint(e.clientX, e.clientY);
      for (const el of Object.values(this.sqEls)) el.classList.remove('hover');
      if (over && (this.marks.dests || []).includes(over)) this.sqEls[over].classList.add('hover');
    };
    const up = (e) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      d.p.el.classList.remove('drag');
      for (const el of Object.values(this.sqEls)) el.classList.remove('hover');
      const to = this.squareFromPoint(e.clientX, e.clientY);
      if (d.moved && to && to !== d.from && (this.marks.dests || []).includes(to)) {
        d.p.el.style.transition = 'none';
        this.placeEl(d.p.el, to);
        void d.p.el.offsetWidth;
        d.p.el.style.transition = '';
        this.tryMove(d.from, to);
        return;
      }
      // Dropped back or on a bad square: snap back
      this.placeEl(d.p.el, d.from);
      if (!d.moved && d.wasSelected) this.deselect();
    };
    this.wrap.addEventListener('pointerdown', down);
    this.wrap.addEventListener('pointermove', move);
    this.wrap.addEventListener('pointerup', up);
    this.wrap.addEventListener('pointercancel', up);
    this.wrap.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      // right click also cancels a premove
      if ((this.marks.premove || []).length && this.opts.onPremove) { this.deselect(); this.setPremove(null); this.opts.onPremove(null); }
    });
  }

  destroy() { this.wrap.remove(); }
}
