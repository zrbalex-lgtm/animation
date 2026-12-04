// =====================================================================
// FIREPOWER II (fast) — the FIREPOWER blaster duel on three.js, tuned for frame rate.
// The choreography, the shots and the rule (no bolt passes through a body)
// are the same as in FIREPOWER; lighting, shadows, ambient occlusion,
// bloom, depth of field and the sky now come from three.js.
// =====================================================================
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { Sky } from "three/addons/objects/Sky.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

try {
"use strict";
// =====================================================================
// THE MONOLITH — one continuous shot, ~10 seconds.
// Everything is generated in code: geometry, animation, light and sound.
// =====================================================================

// ---------------------------------------------------------------- math
const D = Math.PI / 180;
function ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; }
function mul(a, b) {
  const o = new Float32Array(16);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    o[i + j * 4] = a[i] * b[j * 4] + a[i + 4] * b[j * 4 + 1] + a[i + 8] * b[j * 4 + 2] + a[i + 12] * b[j * 4 + 3];
  }
  return o;
}
function M(...ms) { let r = ms[0]; for (let i = 1; i < ms.length; i++) r = mul(r, ms[i]); return r; }
function T(x, y, z) { const m = ident(); m[12] = x; m[13] = y; m[14] = z; return m; }
function S(x, y, z) { const m = ident(); m[0] = x; m[5] = y; m[10] = z; return m; }
function RX(a) { const c = Math.cos(a), s = Math.sin(a), m = ident(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
function RY(a) { const c = Math.cos(a), s = Math.sin(a), m = ident(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
function RZ(a) { const c = Math.cos(a), s = Math.sin(a), m = ident(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
function perspective(fovy, aspect, n, f) {
  const t = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
  m[0] = t / aspect; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m;
}
function ortho(l, r, b, t, n, f) {
  const m = ident(); m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
  m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); return m;
}
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerp = (a, b, p) => a + (b - a) * p;
const lerp3 = (a, b, p) => [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)];
function lookAt(e, t, up) {
  const z = norm(sub(e, t)), x = norm(cross(up, z)), y = cross(z, x), m = new Float32Array(16);
  m[0] = x[0]; m[4] = x[1]; m[8] = x[2]; m[1] = y[0]; m[5] = y[1]; m[9] = y[2]; m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
  m[12] = -dot(x, e); m[13] = -dot(y, e); m[14] = -dot(z, e); m[15] = 1; return m;
}
function invert(a) {
  const o = new Float32Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det; o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det; o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det; o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det; o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det; o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det; o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det; o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det; o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return o;
}
function xform(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; }
// sRGB hex -> linear colour (the renderer works in linear HDR)
function hexL(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.pow(c / 255, 2.2)); }
function rnd(seed) { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi;
  const h = (a, b) => rnd(a * 57.3 + b * 131.9);
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  return lerp(lerp(h(xi, zi), h(xi + 1, zi), sx), lerp(h(xi, zi + 1), h(xi + 1, zi + 1), sx), sz);
}

// ---------------------------------------------------------------- timeline helpers
function ease(p, e) { return e === "l" ? p : e === "o" ? 1 - (1 - p) * (1 - p) : e === "i" ? p * p : e === "i3" ? p * p * p : p * p * (3 - 2 * p); }
function K(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t < b[0]) return a[1] + (b[1] - a[1]) * ease((t - a[0]) / (b[0] - a[0]), b[2]);
  }
  return keys[keys.length - 1][1];
}
const seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const frac = x => x - Math.floor(x);

// ---------------------------------------------------------------- GL setup

const FACES = [
  [[1, 0, 0], [[.5, -.5, -.5], [.5, .5, -.5], [.5, .5, .5], [.5, -.5, .5]]],
  [[-1, 0, 0], [[-.5, -.5, .5], [-.5, .5, .5], [-.5, .5, -.5], [-.5, -.5, -.5]]],
  [[0, 1, 0], [[-.5, .5, -.5], [-.5, .5, .5], [.5, .5, .5], [.5, .5, -.5]]],
  [[0, -1, 0], [[-.5, -.5, .5], [-.5, -.5, -.5], [.5, -.5, -.5], [.5, -.5, .5]]],
  [[0, 0, 1], [[.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5], [-.5, -.5, .5]]],
  [[0, 0, -1], [[-.5, -.5, -.5], [-.5, .5, -.5], [.5, .5, -.5], [.5, -.5, -.5]]],
];
// ---------------------------------------------------------------- static geometry built from boxes and voxel faces (vertex colours, baked contact shading)
class VGeo {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, n, ca, cb, cc) {
    const e1 = sub(b, a), e2 = sub(c, a), cr = cross(e1, e2);
    if (dot(cr, n) < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; }
    for (const [p, col] of [[a, ca], [b, cb], [c, cc]]) { this.p.push(...p); this.n.push(...n); this.c.push(...col); }
  }
  quad(pts, n, col, aos) {
    const cs = aos.map(a => col.map(v => v * a));
    this.tri(pts[0], pts[1], pts[2], n, cs[0], cs[1], cs[2]); this.tri(pts[0], pts[2], pts[3], n, cs[0], cs[2], cs[3]);
  }
  box(x, y, z, sx, sy, sz, col, opt = {}) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const v = (i, j, k) => [x + i * hx, y + j * hy, z + k * hz];
    const shade = j => opt.ground ? (j < 0 ? .55 : 1) : 1;   // contact darkening where a box sits on the ground
    const faces = [[[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
      [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
      [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]];
    for (const [n, q] of faces) this.quad(q.map(c => v(...c)), n, col, q.map(c => shade(c[1])));
  }
  build() { const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); return g; }
}

// ---------------------------------------------------------------- palette
const P = {
  sand: ["#c9a46a", "#c39c62", "#d0ad74", "#bd955c"].map(hexL), sandDark: ["#a8834f", "#9c7848"].map(hexL),
  rock: ["#8a6f55", "#7d634b", "#96795c"].map(hexL), metal: ["#6e6a66", "#5f5c59", "#7a7570", "#55524f"].map(hexL),
  rust: hexL("#8a5236"), wallTan: ["#b59a78", "#a88d6c", "#c0a582"].map(hexL), dark: hexL("#24211f"),
  lamp: hexL("#ffb35a"), stripe: hexL("#d1862c"), crate: ["#6b6f63", "#5d6257"].map(hexL), crateBand: hexL("#c08a2e"),
  barrel: hexL("#a33a24"), barrelBand: hexL("#3a3634"), glass: hexL("#7fd8ff"),
};

// ---------------------------------------------------------------- terrain: flat packed sand arena, dunes beyond
const TX0 = -48, TX1 = 48, TZ0 = -34, TZ1 = 40;
function H(bx, bz) {
  if (bx < TX0 || bx >= TX1 || bz < TZ0 || bz >= TZ1) return -99;
  const x = bx + .5, z = bz + .5;
  const d = Math.max(0, Math.abs(x) - 17) * .8 + Math.max(0, -z - 11) * .7 + Math.max(0, z - 13) * .5;
  if (d <= 0) return 0;
  const n = noise2(bx * .09, bz * .09) * 5 + noise2(bx * .3 + 7, bz * .3) * 1.2;
  return Math.max(0, Math.min(18, Math.floor(d * .45 + n * Math.min(1, d / 6))));
}
const HC = new Map();
function Hc(bx, bz) { const k = bx * 100000 + bz; let v = HC.get(k); if (v === undefined) { v = H(bx, bz); HC.set(k, v); } return v; }
const solid = (x, y, z) => y < Hc(x, z);
const terrain = new VGeo();
const AOF = [0.35, 0.58, 0.8, 1];
function voxelFace(bx, by, bz, f, col) {
  const [n, q] = FACES[f], axis = n[0] ? 0 : n[1] ? 1 : 2, pts = [], aos = [];
  for (const c of q) {
    const e1 = [0, 0, 0], e2 = [0, 0, 0], tang = [0, 1, 2].filter(a => a !== axis);
    e1[tang[0]] = Math.sign(c[tang[0]]); e2[tang[1]] = Math.sign(c[tang[1]]);
    const b = [bx + n[0], by + n[1], bz + n[2]];
    const s1 = solid(b[0] + e1[0], b[1] + e1[1], b[2] + e1[2]) ? 1 : 0, s2 = solid(b[0] + e2[0], b[1] + e2[1], b[2] + e2[2]) ? 1 : 0;
    const cr = solid(b[0] + e1[0] + e2[0], b[1] + e1[1] + e2[1], b[2] + e1[2] + e2[2]) ? 1 : 0;
    aos.push(AOF[s1 && s2 ? 0 : 3 - s1 - s2 - cr]); pts.push([bx + .5 + c[0], by + .5 + c[1], bz + .5 + c[2]]);
  }
  terrain.quad(pts, n, col, aos);
}
for (let bx = TX0; bx < TX1; bx++) for (let bz = TZ0; bz < TZ1; bz++) {
  const h = Hc(bx, bz), r = rnd(bx * 7.7 + bz * 3.3);
  const tracks = Math.abs(bz + 4.5) < 1 && Math.abs(bx) < 17 && r < .5; // tyre ruts across the yard
  voxelFace(bx, h - 1, bz, 2, tracks ? P.sandDark[0] : P.sand[Math.floor(r * 4)]);
  for (const [dx, dz, f] of [[1, 0, 0], [-1, 0, 1], [0, 1, 4], [0, -1, 5]]) {
    let nh = Hc(bx + dx, bz + dz); if (nh === -99) nh = h - 3;
    for (let y = Math.max(nh, h - 5); y < h; y++) voxelFace(bx, y, bz, f, y > h - 3 ? P.sand[(y + bx) & 3] : P.rock[((y + bz) % 3 + 3) % 3]);
  }
}
const terrainMesh = terrain;

// ---------------------------------------------------------------- the outpost
const props = new VGeo();
const LAMPS = new VGeo();
const box = (x, y, z, sx, sy, sz, col, opt) => { props.box(x, y, z, sx, sy, sz, col, opt); if (col === P.lamp) LAMPS.box(x, y, z, sx * 1.02, sy * 1.02, sz * 1.02, col); };
// back wall with panels, a big door, pipes and lamps
for (let i = 0; i < 16; i++) {
  const x = -15 + i * 2, door = Math.abs(x) < 2;
  if (!door) box(x, 2.6, 9.5, 1.96, 5.2, 1, P.wallTan[i % 3], { ground: 1 });
  box(x, 5.35, 9.5, 2.0, .3, 1.2, P.metal[1]);
  if (i % 3 === 1 && !door) { box(x, 3.6, 8.95, .9, .16, .1, P.lamp, { rune: 0 }); }
}
box(0, 5.6, 9.6, 5, 1, 1.2, P.metal[2]); box(0, 2.2, 9.8, 3.6, 4.4, .4, P.dark); box(0, 4.55, 9.2, 4.2, .25, .4, P.stripe);
for (const sx of [-1, 1]) {
  box(sx * 2.1, 2.6, 9.3, .5, 5.2, .9, P.metal[0], { ground: 1 });
  box(sx * 16.5, 4.5, 9.5, 3, 9, 3, P.wallTan[1], { ground: 1 }); box(sx * 16.5, 9.2, 9.5, 3.6, .4, 3.6, P.metal[1]);
  box(sx * 16.5, 10.6, 9.5, .2, 2.6, .2, P.metal[3]); box(sx * 16.5, 11.9, 9.5, .7, .1, .7, P.metal[2]);
  box(sx * 9, 4.2, 9.0, 3, .25, .25, P.metal[3]); box(sx * 9, 1.1, 8.95, .25, 2.2, .25, P.metal[3]);
}
// a docked cargo ship behind the wall
const ship = [[8, 7, 24, 14, 4, 8], [8, 9.5, 24, 10, 2, 6], [1.5, 6.5, 24, 3, 2.5, 5], [14.5, 6.5, 24, 3, 3, 9], [8, 5, 20.3, 6, 1, .6]];
ship.forEach(([x, y, z, a, b, c], i) => box(x, y, z, a, b, c, P.metal[i % 4]));
box(8, 7, 19.9, 8, .3, .1, P.lamp); for (const x of [3, 13]) box(x, 4.2, 24, .6, 4.4, .6, P.metal[3]);
// side shacks and antenna
box(-12, 1.6, 4, 4, 3.2, 3.5, P.wallTan[2], { ground: 1 }); box(-12, 3.35, 4, 4.4, .3, 3.9, P.metal[1]);
box(-12, 1.2, 2.2, 1.2, 2.2, .1, P.dark); box(12.5, 1.4, -6, 3.5, 2.8, 3, P.wallTan[0], { ground: 1 }); box(12.5, 2.95, -6, 3.9, .3, 3.4, P.rust);
box(-14, 6, -7, .25, 12, .25, P.metal[3]); box(-14, 11, -7, 2, .15, .15, P.metal[2]); box(-14, 12, -7, .4, .4, .4, P.lamp);
// cover: crates, barrels, a low wall, a pillar
const CRATE_A = [-5.2, .6, .4], CRATE_B = [1.5, .55, 1.05], CRATE_FAR = [10, .6, -1.0];
function crate(x, y, z, s) {
  box(x, y, z, s, s, s, P.crate[(x * 3 & 1)], { ground: 1 });
  for (const dy of [-.35, .35]) box(x, y + dy * s, z, s + .04, .1, s + .04, P.crateBand);
  box(x, y, z - s / 2 - .01, s * .5, s * .5, .02, P.metal[0]);
}
crate(...CRATE_A, 1.2); crate(...CRATE_B, 1.1); crate(...CRATE_FAR, 1.2); crate(-8.5, .6, 6.5, 1.2); crate(-8.5, 1.75, 6.5, 1.0);
crate(8.5, .6, 6.2, 1.2); crate(-9.5, .5, -4, 1.0); crate(9.8, 1.8, -1.0, .9);
const WALL = { x0: 3.2, x1: 7.6, z: 3.0, h: 1.1 };
for (let x = WALL.x0; x < WALL.x1; x += .55) box(x + .275, .55, WALL.z, .54, 1.1, .6, P.wallTan[Math.floor(rnd(x) * 3)], { ground: 1 });
box((WALL.x0 + WALL.x1) / 2, 1.14, WALL.z, WALL.x1 - WALL.x0 + .1, .08, .66, P.metal[1]);
const PILLAR = [-3.6, 1.6, -2.8];
box(PILLAR[0], 1.6, PILLAR[2], 1, 3.2, 1, P.wallTan[0], { ground: 1 }); box(PILLAR[0], 3.25, PILLAR[2], 1.2, .2, 1.2, P.metal[2]);
box(PILLAR[0], 2.6, PILLAR[2] - .51, .4, .15, .03, P.lamp);
const BARRELS = [[4.9, .55, -.4], [5.5, .55, .3]];
const BARREL_KEEP = [[7.0, .55, -1.2], [-9.0, .55, -2.8]];
for (const [x, y, z] of BARREL_KEEP) { box(x, y, z, .7, 1.1, .7, P.barrel, { ground: 1 }); box(x, y + .25, z, .74, .08, .74, P.barrelBand); box(x, y - .25, z, .74, .08, .74, P.barrelBand); }
const propsMesh = props;
// the barrels that explode are drawn separately
const barrelGeo = new VGeo(); barrelGeo.box(0, 0, 0, .7, 1.1, .7, P.barrel, { ground: 1 }); barrelGeo.box(0, .25, 0, .74, .08, .74, P.barrelBand); barrelGeo.box(0, -.25, 0, .74, .08, .74, P.barrelBand);
barrelGeo.box(0, .1, -.36, .3, .2, .02, hexL("#e8c84a"));
const barrelMesh = barrelGeo;

const MOTES = 500, moteData = [];
for (let i = 0; i < MOTES; i++) moteData.push((rnd(i * 1.7) - .5) * 30, .2 + rnd(i * 2.9) * 5, -9 + rnd(i * 4.1) * 18, rnd(i * 6.3));
// ---------------------------------------------------------------- choreography
const END = 16.4, CUT = 15.2;
const TT = { // the trooper
  x: [[0, -6.3], [2.6, -6.3], [3.6, -4.6], [6.0, -4.6], [6.5, -3.2, "o"], [7.8, -3.2], [9.0, -2.6], [11.0, -1.0], [13.4, -1.0], [15.0, 4.5, "o"], [17, 4.5]],
  z: [[0, .4], [2.6, .4], [3.6, -3.2], [6.0, -3.2], [6.5, -1.0, "o"], [7.8, -1.0], [9.0, -2.4], [11.0, -1.6], [13.4, -1.6], [15.0, .5, "o"], [17, .5]],
  hop: [[0, 0], [17, 0]], flip: [[0, 0], [17, 0]],
  roll: [[0, 0], [6.0, 0], [6.5, -360], [17, -360]],
  yaw: [[0, 90], [13.4, 90], [14.3, 40], [15.0, -32], [17, -32]],
  drop: [[0, .32], [1.1, .32], [1.22, .04], [2.5, .04], [2.6, .12], [3.6, .12], [3.7, .34], [5.0, .34], [5.1, .4], [5.9, .4], [6.0, .3], [6.5, .3],
         [6.65, .06], [7.2, .06], [7.28, .44, "o"], [7.55, .44], [7.7, .08], [12, .06], [17, .04]],
  bend: [[0, 18], [1.22, 6], [2.6, 12], [3.6, 10], [3.7, 22], [5.1, 30], [5.9, 30], [6.65, 8], [7.28, 32], [7.55, 32], [7.7, 8], [13.4, 6],
         [13.8, 4], [14.9, 14], [17, 14]],
  aim: [[0, 0], [1.1, 0], [1.22, 1], [2.55, 1], [2.65, .7], [3.55, .7], [3.65, 0], [6.62, 0], [6.7, 1], [7.24, 1], [7.28, 0], [7.68, 0], [7.76, 1],
        [13.3, 1], [13.7, 0], [17, 0]],
  headP: [[0, 0], [14.6, 0], [15.0, 22], [17, 22]],
};
const DT = { // the gunslinger
  x: [[0, 6.2], [1.85, 6.2], [2.4, 5.0, "o"], [4.6, 5.0], [5.1, 3.4, "o"], [5.7, .6], [6.65, .6], [7.8, .6], [9.0, 2.5], [12.0, 2.5], [12.6, 3.3, "o"], [17, 3.3]],
  z: [[0, -.2], [1.85, -.2], [2.4, 3.8, "o"], [4.6, 3.8], [5.1, 1.8, "o"], [5.7, -.6], [6.65, -.6], [6.95, .5, "o"], [7.8, .5], [9.0, 1.95], [12.0, 1.95],
      [12.6, 2.5, "o"], [17, 2.5]],
  hop: [[0, 0], [1.85, 0], [2.1, 1.55, "o"], [2.4, 0, "i"], [4.6, 0], [4.85, 1.35, "o"], [5.1, 0, "i"], [12.75, 0], [13.3, -.52, "i"], [17, -.52]],
  flip: [[0, 0], [1.85, 0], [2.4, 360], [12.75, 360], [13.3, 270, "i"], [17, 270]],
  roll: [[0, 0], [17, 0]],
  yaw: [[0, 270], [1.75, 270], [1.85, 360], [2.4, 360], [2.6, 270], [4.5, 270], [4.6, 210], [5.1, 210], [5.4, 255], [5.7, 270], [17, 270]],
  drop: [[0, .1], [1.8, .1], [2.4, .36], [2.6, .38], [3.55, .38], [3.65, .06], [4.15, .06], [4.25, .38], [4.5, .3], [5.1, .25], [5.3, .08], [6.6, .08],
         [6.75, .18], [7.0, .18], [7.1, .06], [8.8, .06], [9.0, .38], [11.1, .38], [11.25, .05], [12.75, .05], [17, .05]],
  bend: [[0, 10], [3.55, 26], [3.65, 8], [4.25, 28], [5.3, 12], [6.7, 5], [6.95, -26], [7.15, 4], [8.8, 6], [9.0, 30], [11.1, 30], [11.25, 6],
         [11.62, -22], [12.0, -8], [12.75, -14], [17, -14]],
  aim: [[0, 1], [1.7, 1], [1.8, 0], [3.6, 0], [3.66, 1], [4.12, 1], [4.2, 0], [5.15, 0], [5.22, 1], [5.85, 1], [6.6, 1], [6.68, 0], [7.12, 0], [7.2, 1],
        [8.5, 1], [8.8, 0], [11.18, 0], [11.3, 1], [11.6, 1], [11.64, 0], [17, 0]],
  headP: [[0, 0], [11.6, 0], [11.7, -15], [12.2, 5], [17, 5]],
};
const RIGID = { t: [[6.0, 6.52]], d: [[1.85, 2.42], [4.6, 5.12], [12.75, 99]] };
const STANCE = { t: { L: [.16, .18], R: [-.16, -.18] }, d: { L: [.15, .16], R: [-.15, -.16] } };
const SLOW = [[1.95, 2.35, .35], [5.3, 5.62, .35], [6.82, 7.05, .3], [11.25, 12.25, .25], [12.62, 12.85, .35]];
function rate(t) { for (const [a, b, r] of SLOW) if (t >= a && t < b) return r; return 1; }
const REAL = []; { let r = 0; for (let i = 0; i <= END * 1000; i++) { REAL.push(r); r += .001 / rate(i / 1000); } }
function realOf(st) { const i = Math.max(0, Math.min(REAL.length - 1, Math.round(st * 1000))); return REAL[i]; }
const T_DISARM = 11.55, T_STUN = 12.6;

// ---------------------------------------------------------------- foot-planting simulation
function rootOf(TR, t) { return { x: K(TR.x, t), z: K(TR.z, t), yaw: K(TR.yaw, t) * D }; }
function homeOf(who, TR, side, t) {
  const r = rootOf(TR, t), [lat, fwd] = STANCE[who][side], c = Math.cos(r.yaw), s = Math.sin(r.yaw);
  return [r.x + c * lat + s * fwd, r.z - s * lat + c * fwd];
}
function simulateFeet(who, TR) {
  const DT = 1 / 240, N = Math.ceil((END + 1) / DT), rig = RIGID[who];
  const out = { L: new Float32Array(N * 4), R: new Float32Array(N * 4), DT };
  const st = {};
  for (const side of ["L", "R"]) { const h = homeOf(who, TR, side, -.5); st[side] = { pos: h, step: null }; }
  const isRigid = t => rig.some(([a, b]) => t >= a && t < b);
  for (let i = 0; i < N; i++) {
    const t = i * DT - .5 + .5; // sample from t = 0
    const rigid = isRigid(t);
    const r0 = rootOf(TR, t), r1 = rootOf(TR, t + .05), spd = Math.hypot(r1.x - r0.x, r1.z - r0.z) / .05;
    for (const side of ["L", "R"]) {
      const f = st[side], other = st[side === "L" ? "R" : "L"];
      const home = homeOf(who, TR, side, t);
      if (rigid) { f.pos = home; f.step = null; }
      else if (f.step) {
        if (t >= f.step.t1) { f.pos = f.step.to; f.step = null; }
      } else if (!other.step && Math.hypot(home[0] - f.pos[0], home[1] - f.pos[1]) > .3) {
        const dur = Math.max(.13, .3 - spd * .028);
        const ahead = homeOf(who, TR, side, t + dur * .9);
        f.step = { t0: t, t1: t + dur, from: f.pos, to: ahead, h: Math.min(.22, .08 + spd * .025) };
      }
      let x = f.pos[0], z = f.pos[1], y = 0, p = 0;
      if (f.step) {
        const q = (t - f.step.t0) / (f.step.t1 - f.step.t0), e = q * q * (3 - 2 * q);
        x = lerp(f.step.from[0], f.step.to[0], e); z = lerp(f.step.from[1], f.step.to[1], e);
        y = Math.sin(Math.PI * q) * f.step.h; p = -Math.sin(Math.PI * q) * .4;
      }
      out[side].set([x, y, z, p], i * 4);
    }
  }
  return out;
}
function footAt(sim, side, t) {
  const f = Math.max(0, t) / sim.DT, i = Math.min(Math.floor(f), sim.L.length / 4 - 2), k = f - i, a = sim[side];
  return [0, 1, 2, 3].map(j => lerp(a[i * 4 + j], a[(i + 1) * 4 + j], k));
}

const SIM = { t: simulateFeet("t", TT), d: simulateFeet("d", DT) };

// ---------------------------------------------------------------- rig
const L1 = .36, L2 = .34, ANKLE = .09;
function legIK(dy, dz) {
  const d = Math.min(Math.hypot(dz, dy), L1 + L2 - 1e-3);
  const a = Math.atan2(dz, -dy);
  const alpha = Math.acos(Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const knee = Math.PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))));
  return [a + alpha, knee];
}
function rigLegs(root, rootPos, yaw, sc, hipH, sim, t, part, col, air = 0, kick = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const [side, hx] of [["L", .13], ["R", -.13]]) {
    const [fx, fy, fz, fp] = footAt(sim, side, t);
    const wx = (fx - rootPos[0]) / sc, wz = (fz - rootPos[2]) / sc;
    const lx = c * wx - s * wz, lz = s * wx + c * wz;
    let dx = lx - hx, dy = (fy + ANKLE) / sc - hipH - rootPos[1] / sc, dz = lz;
    if (side === "R" && kick > 0) { dx = lerp(dx, 0, kick); dy = lerp(dy, -.25, kick); dz = lerp(dz, .62, kick); }
    // in the air the legs tuck up instead of reaching for the ground
    if (air > 0) { dx = lerp(dx, 0, air); dy = lerp(dy, -.38, air); dz = lerp(dz, side === "L" ? .25 : -.05, air); }
    const sideA = Math.atan2(dx, -dy), dyy = -Math.hypot(dx, dy);
    const [thigh, knee] = legIK(dyy, dz);
    const Lg = M(root, T(hx, hipH, 0), RZ(sideA), RX(-thigh));
    part(Lg, 0, -L1 / 2, 0, .2, L1 + .04, .22, col.pants);
    const Sh = M(Lg, T(0, -L1, 0), RX(knee));
    part(Sh, 0, -L2 / 2, 0, .18, L2, .2, col.pants);
    part(Sh, 0, -L2 * .45, 0, .21, .16, .23, col.boot);
    if (air > .5 || (side === "R" && kick > .3)) part(M(Sh, T(0, -L2, 0), RX(-knee + thigh * 0)), 0, -.045, .06, .2, .1, .32, col.boot);
    else part(M(T(fx, fy + ANKLE * sc, fz), RY(yaw), S(sc, sc, sc), RX(fp)), 0, -.045, .06, .2, .1, .32, col.boot);
  }
}

const TC = { // trooper colours: navy armour, black undersuit, orange visor, red shoulder stripe
  suit: hexL("#1b1d22"), armor: hexL("#2c3d5c"), armorHi: hexL("#3c5378"), stripe: hexL("#b8322a"), visor: hexL("#ff9a3c"),
  pants: hexL("#1b1d22"), boot: hexL("#15161a"), metal: hexL("#4a4d52"), gun: hexL("#2a2c30"), bolt: hexL("#ff5a2a"),
};
const DC = { // gunslinger colours: dust coat, teal scarf, green goggles
  coat: hexL("#6b4a33"), coatDark: hexL("#523826"), shirt: hexL("#8f7a5a"), pants: hexL("#9b8662"), boot: hexL("#3a2a1e"), skin: hexL("#c98d66"),
  hair: hexL("#2a1d16"), scarf: hexL("#2c8c8a"), goggle: hexL("#7dff8a"), strap: hexL("#2b2420"), gun: hexL("#4a4440"), bolt: hexL("#6dff7a"),
};
function aimBlend(TR, t, self, other) {
  const k = n => K(TR[n], t), a = k("aim");
  const yaw = k("yaw") * D, op = K(other.x, t), oz = K(other.z, t), sx = K(self.x, t), sz = K(self.z, t);
  let ay = Math.atan2(op - sx, oz - sz) - yaw;
  while (ay > Math.PI) ay -= 2 * Math.PI; while (ay < -Math.PI) ay += 2 * Math.PI;
  const elev = Math.atan2(1.2 - 1.45, Math.hypot(op - sx, oz - sz)) / D;
  return { a, twist: Math.max(-80, Math.min(80, ay / D)) * a, elev };
}
// Builds a fighter. Returns key points (muzzle, chest, gun frame) for the effects.
function fighter(who, t, list) {
  const isT = who === "t", TR = isT ? TT : DT, OT = isT ? DT : TT, col = isT ? TC : DC, sim = SIM[who];
  const add = (m, c, opt = {}) => list && list.push({ m, col: c, em: opt.em || 0, cast: opt.cast !== false, who });
  const part = (base, x, y, z, sx, sy, sz, c, opt) => add(M(base, T(x, y, z), S(sx, sy, sz)), c, opt);
  const k = n => K(TR[n], t);
  const pos = [k("x"), k("hop"), k("z")], yaw = k("yaw") * D, flip = k("flip") * D, roll = k("roll") * D;
  const breath = Math.sin(t * 2.6 + (isT ? 0 : 1));
  const hipH = .72 - k("drop");
  const spinning = Math.abs(Math.sin(flip / 2)) + Math.abs(Math.sin(roll / 2));
  const fallen = !isT && t > 12.75;
  const air = fallen ? 0 : Math.min(1, Math.max(seg(pos[1], .08, .3), spinning * 3));
  const root = M(T(pos[0], pos[1], pos[2]), RY(yaw), T(0, hipH, 0), RX(flip), RZ(roll), T(0, -hipH, 0));
  if (fallen) { // limp legs, lying
    for (const hx of [.13, -.13]) { const Lg = M(root, T(hx, hipH, 0), RX(-(8 + Math.sin(hx * 40) * 6) * D));
      part(Lg, 0, -L1 / 2, 0, .2, L1 + .04, .22, col.pants); part(Lg, 0, -L1 - L2 / 2, .02, .18, L2, .2, col.pants);
      part(Lg, 0, -L1 - L2 + .02, .08, .2, .1, .32, col.boot); }
  } else rigLegs(root, pos, yaw, 1, hipH, sim, t, part, col, air);
  const ab = aimBlend(TR, t, TR, OT);
  const torso = M(root, T(0, hipH, 0), RX(k("bend") * D), RY(ab.twist * D), T(0, breath * .006, 0));
  const head = M(torso, T(0, .72, .02), RX((k("headP") - ab.elev * ab.a * .5) * D));
  if (isT) {
    part(torso, 0, .08, 0, .4, .16, .26, TC.metal);
    part(torso, 0, .4, 0, .46, .52, .27, TC.suit);
    part(torso, 0, .5, .02, .5, .3, .3, TC.armor);
    part(torso, 0, .52, .17, .3, .2, .02, TC.armorHi);
    part(torso, 0, .22, .14, .34, .14, .02, TC.armor);
    for (const x of [-.15, 0, .15]) part(torso, x, .07, .15, .09, .1, .04, TC.metal); // belt pouches
    part(torso, 0, .45, -.2, .36, .36, .14, TC.armor); part(torso, 0, .62, -.28, .06, .3, .02, TC.metal); // backpack + antenna stub
    part(head, 0, .21, 0, .44, .44, .44, TC.armor);
    part(head, 0, .44, -.02, .3, .06, .4, TC.armorHi);                // crest
    part(head, 0, .24, .224, .38, .07, .01, TC.visor, { em: 3.2, cast: false });  // single horizontal visor
    part(head, 0, .1, .2, .3, .1, .06, TC.suit);                      // chin vent block
    for (const x of [-.24, .24]) part(head, x, .2, -.02, .05, .14, .16, TC.metal); // side comm pods
  } else {
    part(torso, 0, .4, 0, .46, .52, .27, DC.shirt);
    part(torso, 0, .08, 0, .4, .14, .26, DC.strap);
    part(torso, -.12, .07, .15, .12, .12, .04, DC.coatDark); // holster
    for (const s of [-1, 1]) { part(torso, s * .2, .4, .03, .1, .56, .31, DC.coat); }
    part(torso, 0, .42, -.15, .48, .58, .04, DC.coat);
    let tail = M(torso, T(0, .02, -.1)); // coat tails swing behind
    const vx = K(DT.x, t + .03) - K(DT.x, t - .03), vz = K(DT.z, t + .03) - K(DT.z, t - .03), mv = Math.min(1, Math.hypot(vx, vz) * 8);
    if (isT === false) for (let i = 0; i < 2; i++) { tail = M(tail, RX((10 + mv * 35 + Math.sin(t * 3 + i) * 5) * D)); part(tail, 0, -.16, -.02, .48 - i * .04, .32, .04, DC.coat); tail = M(tail, T(0, -.3, 0)); }
    part(torso, 0, .7, .03, .44, .12, .32, DC.scarf);
    part(head, 0, .2, 0, .4, .4, .4, DC.skin);
    part(head, 0, .41, -.03, .42, .08, .42, DC.hair); part(head, 0, .25, -.2, .42, .3, .06, DC.hair);
    part(head, 0, .24, .205, .4, .06, .02, DC.strap);
    for (const x of [-.09, .09]) part(head, x, .24, .215, .12, .09, .02, DC.goggle, { em: 2.2, cast: false });
    part(head, 0, .09, .205, .3, .12, .03, DC.scarf); // scarf over the mouth
  }
  // arms: aim pose blended with a carry pose
  const a = ab.a, el = ab.elev;
  const rS = lerp(isT ? 40 : 15, 90 + el, a), rE = lerp(isT ? 70 : 20, 4, a), rSide = lerp(5, isT ? -6 : 2, a);
  const disarmed = !isT && t > T_DISARM + .02;
  const flinch = disarmed ? Math.max(0, 1 - (t - T_DISARM) / .5) : 0;
  const armR = M(torso, T(-.29, .6, 0), RZ(-(rSide + flinch * 40) * D), RX(-(rS + breath * 1.5 * (1 - a) + flinch * 50) * D));
  const sleeve = isT ? TC.armor : DC.coat, hand = isT ? TC.suit : DC.skin;
  part(armR, 0, -.15, 0, .17, .32, .18, sleeve);
  const foreR = M(armR, T(0, -.3, 0), RX(-rE * D));
  part(foreR, 0, -.13, 0, .15, .28, .16, isT ? TC.suit : DC.coat); part(foreR, 0, -.3, .01, .14, .1, .14, hand);
  const lS = isT ? lerp(35, 78 + el, a) : lerp(10, 15, a) + (t > 12.0 && t < 12.7 ? 40 * seg(t, 12.0, 12.3) : 0);
  const lE = isT ? lerp(70, 38, a) : 20, lSide = isT ? lerp(-10, -34, a) : 12;
  const armL = M(torso, T(.29, .6, 0), RZ(lSide * D), RX(-lS * D));
  part(armL, 0, -.15, 0, .17, .32, .18, sleeve);
  const foreL = M(armL, T(0, -.3, 0), RX(-lE * D));
  part(foreL, 0, -.13, 0, .15, .28, .16, isT ? TC.suit : DC.coat); part(foreL, 0, -.3, .01, .14, .1, .14, hand);
  if (isT) { part(armR, -.05, -.02, 0, .08, .1, .19, TC.stripe); part(armL, .05, -.02, 0, .08, .1, .19, TC.stripe); }
  // weapon in the right hand, barrel along the forearm
  const gun = M(foreR, T(0, -.31, .02), RX(90 * D));
  let muzzle;
  if (isT) {
    part(gun, 0, .02, .18, .09, .13, .62, TC.gun); part(gun, 0, .1, .2, .05, .05, .2, TC.metal);
    part(gun, 0, -.08, .02, .07, .16, .08, TC.gun); part(gun, 0, .02, .56, .05, .05, .2, TC.metal);
    part(gun, 0, .02, .67, .06, .06, .03, TC.bolt, { em: 3, cast: false });
    muzzle = xform(gun, [0, .02, .7]);
  } else if (!disarmed) {
    part(gun, 0, .03, .1, .07, .1, .34, DC.gun); part(gun, 0, -.06, -.02, .06, .14, .07, DC.coatDark);
    part(gun, 0, .03, .28, .05, .05, .04, DC.bolt, { em: 2.5, cast: false });
    muzzle = xform(gun, [0, .03, .31]);
  } else muzzle = xform(gun, [0, 0, .3]);
  return { pos, gun, muzzle, chest: xform(torso, [0, .45, 0]), head: xform(head, [0, .22, 0]), root, torso };
}

// ---------------------------------------------------------------- shots fired
// Each bolt: who fires, when, and what it hits (a point on scenery, or one of the two winning hits).
const SHOTS = [
  ["d", .3, [-4.58, .95, .2]], ["d", .6, [-4.58, .7, .55]], ["d", .9, [-4.58, 1.05, .45]],
  ["t", 1.3, [4.58, .75, -.45]], ["t", 1.55, "barrel"],
  ["t", 2.95, [4.6, 1.02, 2.68]], ["t", 3.3, [5.7, .95, 2.68]],
  ["d", 3.7, [-3.08, 1.5, -2.62]], ["d", 4.0, [-3.08, 1.95, -2.9]],
  ["d", 5.25, [-3.08, 1.2, -2.55]], ["d", 5.4, [-3.08, 2.2, -2.95]], ["d", 5.55, [-3.08, 1.75, -2.7]], ["d", 5.7, [-3.3, 0.0, -1.7]],
  ["t", 6.8, [9.38, .95, -1.0]], ["d", 7.3, [-3.08, 1.65, -2.45]],
  ["t", 8.0, [9.38, 1.1, -0.7]], ["d", 8.3, [-9.98, 1.9, 2.9]],
  ["t", 9.2, [.93, .7, .75]], ["t", 9.5, [.93, .95, 1.3]], ["t", 9.8, [.93, .45, 1.1]], ["t", 10.1, [1.2, 1.12, .95]],
  ["t", T_DISARM, "pistol"], ["t", T_STUN, "chest"],
];
const BOLT_SPEED = 42;
const BOLTS = SHOTS.map(([who, t0, to], i) => {
  const from = fighter(who, t0, null).muzzle;
  let end, kind = "spark";
  if (to === "barrel") { end = [BARRELS[0][0] - .36, .7, BARRELS[0][2]]; kind = "barrel"; }
  else if (to === "pistol" || to === "chest") { // aim where the target will be when the bolt arrives
    kind = to; let tt = t0 + .15;
    for (let k = 0; k < 4; k++) { const f = fighter("d", tt, null); end = to === "pistol" ? xform(f.gun, [0, .03, .12]) : f.chest; tt = t0 + Math.hypot(...sub(end, from)) / BOLT_SPEED; }
  } else end = to;
  const len = Math.hypot(...sub(end, from));
  return { who, t0, from, end, t1: t0 + len / BOLT_SPEED, kind, i, col: who === "t" ? TC.bolt : DC.bolt };
});
function boltAt(b, t) { const p = (t - b.t0) / (b.t1 - b.t0); return p < 0 || p > 1 ? null : lerp3(b.from, b.end, p); }
const T_BOOM = BOLTS.find(b => b.kind === "barrel").t1;
const T_HITGUN = BOLTS.find(b => b.kind === "pistol").t1;
const T_HITSTUN = BOLTS.find(b => b.kind === "chest").t1;
// clearance check (used during development): smallest distance between each bolt and each body while it flies
window.checkBolts = () => BOLTS.map(b => {
  let md = { t: 9, d: 9 };
  for (let t = b.t0 + .02; t < b.t1; t += .004) {
    const p = boltAt(b, t); if (!p) continue;
    for (const w of ["t", "d"]) {
      if (w === b.who) continue;
      const f = fighter(w, t, null), a = [f.pos[0], f.pos[1] + .1, f.pos[2]], h = f.head;
      const ab = sub(h, a), ap = sub(p, a), u = Math.max(0, Math.min(1, dot(ap, ab) / dot(ab, ab)));
      const c = [a[0] + ab[0] * u, a[1] + ab[1] * u, a[2] + ab[2] * u];
      md[w] = Math.min(md[w], Math.hypot(...sub(p, c)) - .25);
    }
  }
  return { i: b.i, who: b.who, t: b.t0, kind: b.kind, clearance: +Math.min(md.t, md.d).toFixed(2) };
});

// ---------------------------------------------------------------- effects timeline
const BURSTS = [];
function burst(t, p, n, o) { BURSTS.push({ t, p, n, spd: 2, life: .6, size: .05, grav: 9, col: hexL("#8d8478"), add: false, seed: BURSTS.length * 37 + 3, up: 1, ...o }); }
const SCORCH = [];
for (const b of BOLTS) {
  if (b.kind === "spark") {
    burst(b.t1, b.end, 14, { spd: 3.5, life: .45, size: .025, grav: 6, col: b.col, add: true });
    burst(b.t1, b.end, 8, { spd: 1.6, life: .7, size: .06, grav: 5, col: b.end[1] < .1 ? P.sand[1] : P.metal[1] });
    SCORCH.push({ t: b.t1, p: b.end });
  }
}
// barrel explosion
const BOOM = [BARRELS[0][0] + .3, .6, BARRELS[0][2] + .3];
burst(T_BOOM, BOOM, 60, { spd: 7, life: .9, size: .05, grav: 4, col: hexL("#ffb347"), add: true });
burst(T_BOOM, BOOM, 26, { spd: 5, life: 1.4, size: .1, grav: 9, col: hexL("#3a3634") });
const SMOKE = []; for (let i = 0; i < 26; i++) SMOKE.push({ a: rnd(i * 3.3) * 6.283, r: rnd(i * 5.1) * .9, s: .5 + rnd(i * 7.7) * .7, v: .9 + rnd(i * 9.9) * 1.4 });
const BARREL_FLY = BARRELS.map((p, i) => ({ p, v: [(i ? 2.2 : 1.2), 5.5 + i * 1.5, (i ? 2.4 : -1.6)], spin: 7 + i * 3 }));
// the disarm: pistol knocked spinning out of the hand
const PISTOL0 = fighter("d", T_HITGUN, null).gun;
burst(T_HITGUN, xform(PISTOL0, [0, 0, .1]), 34, { spd: 4.5, life: .6, size: .025, grav: 5, col: TC.bolt, add: true });
burst(T_HITGUN, xform(PISTOL0, [0, 0, .1]), 16, { spd: 3, life: .5, size: .02, grav: 5, col: hexL("#ffffff"), add: true });
function pistolAt(t) {
  const dt = t - T_HITGUN, p0 = [PISTOL0[12], PISTOL0[13], PISTOL0[14]], v = [2.4, 3.6, 1.2], g = 9.8;
  const tl = (v[1] + Math.sqrt(v[1] * v[1] + 2 * g * (p0[1] - .05))) / g, tt = Math.min(dt, tl), slide = Math.max(0, Math.min(dt - tl, .4));
  const x = p0[0] + v[0] * (tt + slide * .5 - slide * slide * .6), z = p0[2] + v[2] * (tt + slide * .5 - slide * slide * .6);
  const y = Math.max(.05, p0[1] + v[1] * tt - .5 * g * tt * tt);
  return M(T(x, y, z), RY(tt * 9 + slide * 2), RX(tt * 14));
}
// stun hit
burst(T_HITSTUN, fighter("d", T_HITSTUN, null).chest, 40, { spd: 4, life: .7, size: .025, grav: 2, col: hexL("#7fd8ff"), add: true });
burst(13.3, [3.3, .05, 2.5], 18, { spd: 2.2, life: .9, size: .08, grav: 4, col: P.sand[0] });
// dust from the dive, landing, vault, roll
for (const [t, w] of [[2.4, "d"], [5.1, "d"], [6.5, "t"], [7.28, "t"]]) { const p = fighter(w, t, null).pos; burst(t, [p[0], .05, p[2]], 16, { spd: 2, life: .8, size: .08, grav: 3, col: P.sand[2] }); }
const SHAKES = [[T_BOOM, .3], [T_HITGUN, .05], [T_HITSTUN, .08], [13.3, .06]];
const FLASHES = [[T_BOOM, .35], [T_HITGUN, .12], [T_HITSTUN, .22]];
function shakeAt(t) {
  let a = 0; for (const [t0, amp] of SHAKES) { const d = t - t0; if (d >= 0 && d < .7) a += amp * Math.exp(-d * 6); }
  return [Math.sin(t * 91) * a, Math.sin(t * 77 + 1) * a * .7, Math.sin(t * 63) * a * .4];
}
function flashAt(t) { let f = 0; for (const [t0, a] of FLASHES) { const d = t - t0; if (d >= 0 && d < .3) f = Math.max(f, a * (1 - d / .3)); } return f; }

// ---------------------------------------------------------------- camera
function camAt(t, ft, fd) {
  if (t < 1.2) { const p = seg(t, 0, 1.2); return { eye: [8.2 - .4 * p, 1.6, -1.7], target: [-5, .9, .3], fov: 40, focus: 2.6, dof: .35 }; }
  if (t < 2.0) { const p = seg(t, 1.2, 2.0); return { eye: [-7.7, 1.65, -1.1 + .2 * p], target: [5, .9, -.2], fov: 38, focus: 11, dof: .3 }; }
  if (t < 2.6) return { eye: [2.6, .55, .9], target: [5.6, 1.1, 2.9], fov: 52, focus: 3.5, dof: .25 };
  if (t < 4.5) { const p = seg(t, 2.6, 4.5); return { eye: [-.6 + .8 * p, 3.0, -11.2], target: [0, .7, .3], fov: 50, focus: 11, dof: .12 }; }
  if (t < 6.0) { const d = fd.pos; return { eye: [d[0] - 2.4, 1.3, d[2] - 2.2], target: [d[0], 1.1, d[2]], fov: 48, focus: 3.3, dof: .3 }; }
  if (t < 7.6) { const p = seg(t, 6.0, 7.6); return { eye: [-6.5 + .3 * p, 1.6, -1.7], target: [.6, .95, -.2], fov: 44, focus: 3.4, dof: .25 }; }
  if (t < 9.2) { const p = seg(t, 7.6, 9.2); return { eye: [-.9 + p, 1.75, -7.2], target: [-.2, 1.0, .2], fov: 46, focus: 7.5, dof: .15 }; }
  if (t < 11.2) { const q = ft.pos; return { eye: [q[0] - 1.2, 1.65, q[2] + .5], target: [1.6, 1.0, 1.2], fov: 42, focus: 1.6, dof: .3 }; }
  if (t < 12.35) { const p = seg(t, 11.2, 12.35); return { eye: [.5 + .2 * p, 1.35, 3.7], target: [2.4, 1.35, 1.95], fov: 40 - 4 * p, focus: 2.4, dof: .45 }; }
  if (t < 13.7) return { eye: [5.6, 1.35, -1.9], target: [2.6, .9, 1.6], fov: 46, focus: 4.6, dof: .2 };
  const p = seg(t, 13.7, CUT), q = ft.pos;
  return { eye: [.2 + .4 * p, .65, -2.4], target: [3.9, 1.05, 1.3], fov: 44, focus: 5.4, dof: .2 };
}
// orient a box so its z axis runs from a to b
function between(a, b, w, h) {
  const d = sub(b, a), L = Math.hypot(...d) || 1e-4, n = [d[0] / L, d[1] / L, d[2] / L];
  return M(T(...lerp3(a, b, .5)), RY(Math.atan2(n[0], n[2])), RX(-Math.asin(Math.max(-1, Math.min(1, n[1])))), S(w, h, L));
}
// ---------------------------------------------------------------- three.js scene
const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
renderer.setPixelRatio(1);   // render at CSS resolution: the film pass hides the difference, the GPU saves 2x or more
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 16 / 9, .05, 5000);
const LIGHT = norm([-.8, .42, .32]);
const lin = c => new THREE.Color().setRGB(c[0], c[1], c[2]);
scene.fog = new THREE.Fog(lin(hexL("#d8a878")), 70, 300);
// sky: a hazy desert afternoon with the sun low behind the trooper's side
const sky = new Sky(); sky.scale.setScalar(4000); scene.add(sky);
Object.assign(sky.material.uniforms, {}); sky.material.uniforms.turbidity.value = 9; sky.material.uniforms.rayleigh.value = 1.6;
sky.material.uniforms.mieCoefficient.value = .006; sky.material.uniforms.mieDirectionalG.value = .86; sky.material.uniforms.sunPosition.value.set(...LIGHT);
// lights
const sun = new THREE.DirectionalLight(lin(hexL("#ffd2a0")), 3.4); sun.position.set(LIGHT[0] * 40, LIGHT[1] * 40, LIGHT[2] * 40); scene.add(sun, sun.target);
sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 120 }); sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 3;
scene.add(new THREE.HemisphereLight(lin(hexL("#9fc0e8")), lin(hexL("#8a6644")), 1.1));
const mkPoint = () => { const l = new THREE.PointLight(0xffffff, 0, 0, 2); scene.add(l); return l; };
const flashL = mkPoint(), lampL = mkPoint(), boltL = mkPoint(), stunL = mkPoint();
lampL.position.set(0, 3.6, 8.6); lampL.color = lin([1, .62, .28]); lampL.intensity = 14;
// static world
const worldMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 });
const terrainObj = new THREE.Mesh(terrainMesh.build(), worldMat); terrainObj.receiveShadow = true; scene.add(terrainObj);
const propsObj = new THREE.Mesh(propsMesh.build(), worldMat); propsObj.castShadow = propsObj.receiveShadow = true; scene.add(propsObj);
const barrelGeom = barrelMesh.build(), barrelObjs = [0, 1].map(() => { const m = new THREE.Mesh(barrelGeom, worldMat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); return m; });
// lamps glow (emissive copies of the lamp boxes)
// instanced pools: shaded parts (bodies, guns, debris), glowing parts, additive light effects, smoke
function pool(geo, mat, n, shadows) { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
  m.setColorAt(0, new THREE.Color()); m.castShadow = m.receiveShadow = !!shadows; m.count = 0; scene.add(m); return m; }
const unitBox = new THREE.BoxGeometry(1, 1, 1), roundBox = new RoundedBoxGeometry(1, 1, 1, 2, .07);
const bodyPool = pool(roundBox, new THREE.MeshStandardMaterial({ roughness: .55, metalness: .08 }), 900, true);
const glowPool = pool(unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff }), 300, false);
const addPool = pool(unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), 5000, false);
const smokePool = pool(unitBox, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .38, depthWrite: false, roughness: 1 }), 200, false);
const motePool = pool(unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), MOTES, false);
const _m = new THREE.Matrix4(), _c = new THREE.Color();
function push(p, m, col, k = 1) { const i = p.count; if (i >= p.instanceMatrix.count) return; _m.fromArray(m); p.setMatrixAt(i, _m); _c.setRGB(col[0] * k, col[1] * k, col[2] * k); p.setColorAt(i, _c); p.count = i + 1; }
function flush(p) { p.instanceMatrix.needsUpdate = true; if (p.instanceColor) p.instanceColor.needsUpdate = true; }
// post-processing, built for speed:
//  - the scene is drawn ONCE; its depth buffer is kept and reused for depth of field (no second scene render)
//  - ambient occlusion runs at half resolution and only on the high tier
//  - quality drops automatically (high -> medium -> low) if the frame rate cannot keep up
const sceneRT = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: 4 });
sceneRT.depthTexture = new THREE.DepthTexture(16, 16);
const composer = new EffectComposer(renderer, sceneRT);
composer.addPass(new RenderPass(scene, camera));
// depth of field from the stored depth: a 16-tap gather blur sized by each pixel's distance from the focus plane
const dof = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uFocus: { value: 5 }, uAperture: { value: .1 }, uNear: { value: .05 }, uFar: { value: 5000 }, uTexel: { value: new THREE.Vector2(1, 1) }, uMaxBlur: { value: 7 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform float uFocus, uAperture, uNear, uFar, uMaxBlur; uniform vec2 uTexel; varying vec2 vUv;
    float lin(float d){ float z = d * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float coc(vec2 uv){ float z = lin(texture2D(tDepth, uv).x); return min(abs(z - uFocus) * uAperture * .0045 / uTexel.x, uMaxBlur); }   // same circle of confusion as three's BokehPass
    void main(){ float c0 = coc(vUv); vec4 base = texture2D(tDiffuse, vUv); if (c0 < .4) { gl_FragColor = base; return; }
      vec4 acc = base; float w = 1.0;
      for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 16.0);
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * c0 * uTexel;
        float k = smoothstep(0.0, 1.0, coc(uv) / max(c0, .001) + .25);   // keep the sharp foreground from bleeding into the blur
        acc += texture2D(tDiffuse, uv) * k; w += k; }
      gl_FragColor = acc / w; }`,
});
dof.render = function (r, writeBuffer, readBuffer, dt, mask) { this.uniforms.tDepth.value = readBuffer.depthTexture; ShaderPass.prototype.render.call(this, r, writeBuffer, readBuffer, dt, mask); };
composer.addPass(dof);
const gtao = new GTAOPass(scene, camera, 16, 16); gtao.blendIntensity = .8; gtao.updateGtaoMaterial({ radius: .6, distanceExponent: 1.5, thickness: 1, scale: 1 });
{ const set = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => set(Math.max(1, Math.ceil(w / 2)), Math.max(1, Math.ceil(h / 2))); }
composer.addPass(gtao);
const bloom = new UnrealBloomPass(new THREE.Vector2(16, 16), .4, .45, .95); composer.addPass(bloom);
composer.addPass(new OutputPass());
const film = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uFade: { value: 1 }, uBars: { value: .1 }, uAspect: { value: 1.7 } },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uFade, uBars, uAspect; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 q = vUv - .5; q.x *= uAspect / 1.78; c *= 1.0 - smoothstep(.45, 1.05, length(q)) * .55;
      c += (h(vUv * 1000.0 + fract(uTime * 13.0)) - .5) * .035;
      c = mix(c, c * vec3(1.03, 1.0, .95), .5);
      if (vUv.y < uBars || vUv.y > 1.0 - uBars) c = vec3(0.0);
      gl_FragColor = vec4(c * uFade, 1.0); }`,
});
composer.addPass(film);
// quality tiers: 2 = high (AO, 4x MSAA, 2048 shadows), 1 = medium (no AO, 2x MSAA, 1024 shadows), 0 = low (no AO, no DOF, no MSAA, 1024 shadows)
const QNAME = ["low", "medium", "high"];
let quality = -1;
function setQuality(q) {
  q = Math.max(0, Math.min(2, q)); if (q === quality) return; quality = q;
  gtao.enabled = q === 2; dof.enabled = q >= 1;
  const samples = [0, 2, 4][q]; for (const rt of [composer.renderTarget1, composer.renderTarget2]) if (rt.samples !== samples) { rt.samples = samples; rt.dispose(); }
  const sm = q === 2 ? 2048 : 1024; if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  const h = document.getElementById("hint"); if (h) h.innerHTML = `tap / space: pause &nbsp;·&nbsp; R: replay &nbsp;·&nbsp; Q: quality (${QNAME[q]})`;
}
// frame-rate watchdog: averages the last second of real frames and steps quality down while it stays under 48 fps
const fpsWin = []; let fpsHold = 0, manualQ = false;
function watchFps(dtMs) {
  if (manualQ) return; fpsWin.push(dtMs); if (fpsWin.length > 60) fpsWin.shift(); if (fpsHold > 0) { fpsHold--; return; }
  if (fpsWin.length < 45) return; const avg = fpsWin.reduce((a, b) => a + b, 0) / fpsWin.length;
  if (1000 / avg < 48 && quality > 0) { setQuality(quality - 1); fpsWin.length = 0; fpsHold = 30; }
}
{ const qp = new URLSearchParams(location.search).get("q"); if (qp !== null) { manualQ = true; setQuality(+qp); } else setQuality(2); }
addEventListener("keydown", e => { if (e.key === "q" || e.key === "Q") { manualQ = true; setQuality((quality + 2) % 3); } });
let W = 0, Hh = 0;
function resize() { const w = innerWidth, h = innerHeight; if (w === W && h === Hh) return; W = w; Hh = h;
  renderer.setSize(w, h, false); composer.setSize(w, h); dof.uniforms.uTexel.value.set(1 / w, 1 / h); camera.aspect = w / h; camera.updateProjectionMatrix(); film.uniforms.uAspect.value = w / h;
  // 2.39:1 letterbox on wide screens
  film.uniforms.uBars.value = Math.max(0, (1 - (w / h) / 2.39) / 2); }

// ---------------------------------------------------------------- per frame
const lampObj = new THREE.Mesh(LAMPS.build(), new THREE.MeshBasicMaterial({ vertexColors: true })); scene.add(lampObj);
lampObj.material.color.setScalar(2.2);
const SMOKE_COL = hexL("#3b3632"), RING_COL = hexL("#9fe6ff"), FB = [hexL("#ff7a2a"), hexL("#ffd27a")];
function render(t) {
  resize();
  const parts = [];
  const ft = fighter("t", t, parts), fd = fighter("d", t, parts);
  const cam0 = camAt(t, ft, fd), sh = shakeAt(t);
  const eye = [cam0.eye[0] + sh[0], cam0.eye[1] + sh[1], cam0.eye[2] + sh[2]];
  camera.position.set(...eye); camera.fov = cam0.fov; camera.updateProjectionMatrix(); camera.lookAt(...cam0.target);
  // barrels: standing, or thrown by the blast
  for (let i = 0; i < 2; i++) { let m;
    if (t < T_BOOM) m = T(...BARRELS[i]);
    else { const f = BARREL_FLY[i], d = t - T_BOOM, tl = (f.v[1] + Math.sqrt(f.v[1] ** 2 + 2 * 9.8 * .5)) / 9.8, q = Math.min(d, tl);
      m = M(T(f.p[0] + f.v[0] * q, Math.max(.3, f.p[1] + f.v[1] * q - 4.9 * q * q), f.p[2] + f.v[2] * q), RZ(f.spin * q), RX(f.spin * .6 * q), RX(d > tl ? Math.PI / 2 : 0)); }
    barrelObjs[i].matrix.fromArray(m); barrelObjs[i].matrixWorldNeedsUpdate = true; }
  if (t >= T_HITGUN) { const pm = pistolAt(t); parts.push({ m: M(pm, T(0, .03, .1), S(.07, .1, .34)), col: DC.gun, em: 0, cast: true }, { m: M(pm, T(0, -.06, -.02), S(.06, .14, .07)), col: DC.coatDark, em: 0, cast: true }); }
  for (const s of SCORCH) if (t > s.t) parts.push({ m: M(T(s.p[0], Math.max(.012, s.p[1]), s.p[2]), S(.22, .22, .22)), col: hexL("#1c1714"), em: 0, cast: false });
  if (t > T_BOOM) parts.push({ m: M(T(BOOM[0], .012, BOOM[2]), S(2.2, .02, 2.2)), col: hexL("#4a3a2c"), em: 0, cast: false });
  bodyPool.count = glowPool.count = addPool.count = smokePool.count = motePool.count = 0;
  for (const p of parts) { if (p.em > .5) push(glowPool, p.m, p.col, p.em * .8); else push(bodyPool, p.m, p.col); }
  // lights: the latest flash, the bolt in flight, the stun glow
  let flash = { p: [0, -50, 0], c: [0, 0, 0] };
  for (const b of BOLTS) { const dm = t - b.t0; if (dm >= 0 && dm < .1) flash = { p: b.from, c: b.col.map(v => v * 6 * (1 - dm / .1)) };
    const di = t - b.t1; if (di >= 0 && di < .15) flash = { p: b.end, c: b.col.map(v => v * 5 * (1 - di / .15)) }; }
  if (t >= T_BOOM && t < T_BOOM + 1.2) { const k = 1 - (t - T_BOOM) / 1.2; flash = { p: [BOOM[0], 1.2, BOOM[2]], c: [9 * k, 5 * k, 1.8 * k] }; }
  const setL = (l, p, c, s) => { l.position.set(...p); const m = Math.max(c[0], c[1], c[2], 1e-6); l.color.setRGB(c[0] / m, c[1] / m, c[2] / m); l.intensity = m * s; };
  setL(flashL, flash.p, flash.c, 2.4);
  const fly = BOLTS.find(b => boltAt(b, t)); setL(boltL, fly ? boltAt(fly, t) : [0, -50, 0], fly ? fly.col : [0, 0, 0], 1.4);
  const stun = t > T_HITSTUN ? Math.max(.15, 1 - (t - T_HITSTUN) / 1.6) * (1 + Math.sin(t * 60) * .3) : 0;
  setL(stunL, fd.chest, [.4 * stun, 1.3 * stun, 2.0 * stun], 8);
  // particles: debris (shaded), sparks and embers (additive)
  for (const e of BURSTS) { const dt = t - e.t; if (dt < 0 || dt > e.life) continue;
    for (let i = 0; i < e.n; i++) {
      const a = rnd(e.seed + i) * 6.283, b = .15 + rnd(e.seed + i * 3.1) * 1.2, sp = e.spd * (.35 + rnd(e.seed + i * 7.7) * .9);
      const v = [Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp * e.up, Math.sin(a) * Math.cos(b) * sp];
      const kk = 1 - dt / e.life, sz = e.size * (e.add ? kk : (.6 + kk * .6));
      const m = M(T(e.p[0] + v[0] * dt, Math.max(.02, e.p[1] + v[1] * dt - .5 * e.grav * dt * dt), e.p[2] + v[2] * dt), RY(a + dt * 5), RX(dt * 4), S(sz, sz, sz * (e.add ? 2.2 : 1)));
      if (e.add) push(addPool, m, e.col, 5 * kk); else push(bodyPool, m, e.col); } }
  if (t > T_BOOM) for (const s of SMOKE) { const d = t - T_BOOM, q = Math.min(1, d / 4); if (q >= 1) continue;
    const sz = s.s * (.6 + d * .8) * (1 - q * .5), y = .8 + d * s.v;
    push(smokePool, M(T(BOOM[0] + Math.cos(s.a) * (s.r + d * .3), y, BOOM[2] + Math.sin(s.a) * (s.r + d * .3)), RY(s.a + d), S(sz, sz, sz)), SMOKE_COL, 1 - q * .4); }
  if (t > T_BOOM && t < T_BOOM + 1.0) { const d = (t - T_BOOM) / 1.0;
    for (let i = 0; i < 18; i++) { const a = rnd(i * 2.7) * 6.283, b = rnd(i * 4.4) * 1.3, r = (.3 + rnd(i * 6.1) * .9) * ease(d, "o") * 1.6, sz = (.5 + rnd(i) * .5) * (1 - d * .7);
      push(addPool, M(T(BOOM[0] + Math.cos(a) * Math.cos(b) * r, .7 + Math.sin(b) * r * 1.2 + d * .8, BOOM[2] + Math.sin(a) * Math.cos(b) * r), RY(a + d * 3), S(sz, sz, sz)), i % 3 ? FB[0] : FB[1], 3.2 * (1 - d) * .8); } }
  // bolts: a hot core and a soft streak
  for (const b of BOLTS) { const p = boltAt(b, t); if (!p) continue;
    const back = lerp3(b.from, b.end, Math.max(0, (t - .028 - b.t0) / (b.t1 - b.t0)));
    push(addPool, between(back, p, .05, .05), b.col.map(v => v * .5 + .5), 6); push(addPool, between(back, p, .14, .14), b.col, 3 * .35);
    if (b.kind === "chest") for (let k = 0; k < 3; k++) { const q2 = lerp3(back, p, k / 3); push(addPool, M(T(...q2), RY(t * 20 + k), S(.22, .22, .02)), RING_COL, 4 * .6); } }
  for (const b of BOLTS) { const d = t - b.t0; if (d < 0 || d > .07) continue; const k = 1 - d / .07;
    push(addPool, M(T(...b.from), RY(t * 40), S(.22 * k, .22 * k, .22 * k)), b.col.map(v => v * .5 + .5), 8 * k); }
  if (t > T_HITSTUN && t < T_HITSTUN + 1.8) { const k = 1 - (t - T_HITSTUN) / 1.8;
    for (let r = 0; r < 4; r++) { const y = .2 + r * .4, ph = frac(t * 3 + r * .27), R = .35 + ph * .25;
      for (let i = 0; i < 16; i++) { if (rnd(i + r * 20 + Math.floor(t * 30)) < .35) continue; const a = i / 16 * 6.283, c = xform(fd.root, [Math.cos(a) * R, y + .35, Math.sin(a) * R]);
        push(addPool, M(T(...c), RY(-a), S(.03, .03, .14)), RING_COL, 6 * k * (1 - ph)); } } }
  // dust motes drifting in the sunlight
  for (let i = 0; i < MOTES; i++) { const x = moteData[i * 4], y = moteData[i * 4 + 1], z = moteData[i * 4 + 2], ph = moteData[i * 4 + 3];
    const p = [x + Math.sin(t * .23 + ph * 6.28) * .5 + t * .12, y + Math.sin(t * .4 + ph * 9) * .25, z + Math.cos(t * .19 + ph * 4) * .5];
    push(motePool, M(T(...p), RY(ph * 6), S(.018, .018, .018)), [1, .85, .6], .35); }
  for (const p of [bodyPool, glowPool, addPool, smokePool, motePool]) flush(p);
  // camera focus, flash exposure, fades
  const dist = Math.hypot(...sub(cam0.target, eye));
  dof.uniforms.uFocus.value = cam0.focus || dist; dof.uniforms.uAperture.value = cam0.dof || .1; dof.uniforms.uNear.value = camera.near; dof.uniforms.uFar.value = camera.far;
  renderer.toneMappingExposure = .92 + flashAt(t) * 1.0;
  film.uniforms.uTime.value = t; film.uniforms.uFade.value = Math.min(seg(t, 0, .25), 1 - seg(t, CUT - .7, CUT));
  composer.render();
  setOpacity("title", Math.min(seg(t, .3, .8), 1 - seg(t, 1.4, 1.9)));
  setOpacity("tbc", t > CUT - .2 ? Math.min(seg(t, CUT - .2, CUT + .4), 1 - seg(t, END - .4, END - .05)) : 0);
}
function setOpacity(id, v) { document.getElementById(id).style.opacity = Math.round(v * 100) / 100; }

// ---------------------------------------------------------------- sound (synthesized)
const Sound = {
  ctx: null, nodes: [],
  init() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = .75;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.master.connect(comp); comp.connect(c.destination);
      this.verb = c.createConvolver();
      const len = c.sampleRate * 2.2, ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
      this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = .35; this.verb.connect(vg); vg.connect(this.master);
      const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this.noise = nb;
    } catch (e) { this.ctx = null; }
  },
  stop() { for (const n of this.nodes) { try { n.stop(); } catch (e) {} } this.nodes = []; },
  src(buf, loop) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = loop; this.nodes.push(s); return s; },
  osc(type, f) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; this.nodes.push(o); return o; },
  play(from) {
    if (!this.ctx) return;
    this.stop();
    const c = this.ctx, now = c.currentTime + .03, r0 = realOf(from);
    const at = st => now + Math.max(0, realOf(st) - r0), cutT = at(CUT), endT = at(END), ok = st => st >= from;
    const g = v => { const n = c.createGain(); n.gain.value = v; return n; };
    const env = (node, t0, peak, a, d) => { node.gain.setValueAtTime(0, t0); node.gain.linearRampToValueAtTime(peak, t0 + a); node.gain.exponentialRampToValueAtTime(.0008, t0 + a + d); };
    const noiseHit = (t0, type, f, q, peak, a, d, toVerb, sweepTo) => {
      const s = this.src(this.noise, false), fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
      if (sweepTo) fl.frequency.exponentialRampToValueAtTime(sweepTo, t0 + a + d);
      const gg = g(0); env(gg, t0, peak, a, d); s.connect(fl); fl.connect(gg); gg.connect(this.master); if (toVerb) gg.connect(this.verb);
      s.start(t0, Math.random() * 1.2); s.stop(t0 + a + d + .05);
    };
    const tone = (t0, type, f, peak, a, d, toVerb, fTo) => {
      const o = this.osc(type, f), gg = g(0); if (fTo) o.frequency.exponentialRampToValueAtTime(fTo, t0 + a + d);
      env(gg, t0, peak, a, d); o.connect(gg); gg.connect(this.master); if (toVerb) gg.connect(this.verb); o.start(t0); o.stop(t0 + a + d + .05);
    };
    // desert wind
    { const s = this.src(this.noise, true), bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 600; bp.Q.value = .4;
      const gg = g(.09); gg.gain.setValueAtTime(.09, endT - .3); gg.gain.linearRampToValueAtTime(0, endT);
      s.connect(bp); bp.connect(gg); gg.connect(this.master); s.start(now); s.stop(endT); }
    // driving synth score: kick + hats + pulsing bass, breaks for the slow-motion stand-off
    { const beat = 60 / 132;
      const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700;
      const bg = g(.07); lp.connect(bg); bg.connect(this.master);
      const bass = this.osc("sawtooth", 55); bass.connect(lp); bass.start(now); bass.stop(endT);
      const notes = [55, 55, 82.4, 55, 65.4, 55, 73.4, 61.7];
      for (let tt = now, i = 0; tt < cutT; tt += beat / 2, i++) {
        const quiet = (tt > at(11.2) && tt < at(12.6)) || tt > at(13.6);
        bass.frequency.setValueAtTime(notes[i % 8], tt);
        bg.gain.setValueAtTime(quiet ? 0 : .07, tt);
        if (quiet) continue;
        if (i % 4 === 0) tone(tt, "sine", 120, .45, .003, .2, false, 40);
        if (i % 4 === 2) noiseHit(tt, "bandpass", 1900, .8, .16, .002, .12, true);
        noiseHit(tt, "highpass", 8000, .7, .035, .001, .03);
      }
      // closing chord over the hero shot
      for (const [f, a] of [[110, .04], [164.8, .03], [220, .03], [277.2, .02], [329.6, .02]]) {
        const o = this.osc("triangle", f), og = g(0); const t0 = at(13.6); og.gain.setValueAtTime(0, Math.max(now, t0)); og.gain.linearRampToValueAtTime(a, Math.max(now, t0) + 1.2);
        og.gain.setValueAtTime(a, endT - .6); og.gain.linearRampToValueAtTime(0, endT); o.connect(og); og.connect(this.verb); og.connect(this.master); o.start(now); o.stop(endT); } }
    // blaster shots: falling zaps (the trooper's rifle deeper than the pistol), impacts
    for (const b of BOLTS) {
      if (ok(b.t0)) { const tt = at(b.t0), low = b.who === "t";
        tone(tt, "sawtooth", low ? 1500 : 2300, .12, .002, .16, true, low ? 160 : 260);
        tone(tt, "square", low ? 900 : 1400, .05, .002, .1, false, low ? 120 : 200);
        noiseHit(tt, "highpass", 2500, .7, .12, .001, .05); }
      if (ok(b.t1) && b.kind === "spark") { const tt = at(b.t1);
        noiseHit(tt, "bandpass", 1800, 1, .22, .001, .18, true); tone(tt, "sine", 220, .15, .002, .1, false, 80); }
    }
    // barrel explosion
    if (ok(T_BOOM)) { const tt = at(T_BOOM);
      tone(tt, "sine", 70, 1, .003, 2.2, true, 25); noiseHit(tt, "lowpass", 2400, .7, .9, .002, 1.6, true, 180);
      for (let i = 0; i < 10; i++) noiseHit(tt + .3 + rnd(i + 30) * 1.2, "bandpass", 1500 + rnd(i * 3 + 30) * 2500, 2, .06, .002, .05); }
    // dives and vaults
    for (const st of [1.86, 4.62, 6.02]) if (ok(st)) noiseHit(at(st), "bandpass", 700, 1, .2, .1, .3, false, 2000);
    for (const st of [2.4, 5.1, 6.5]) if (ok(st)) { tone(at(st), "sine", 110, .35, .003, .15, false, 45); noiseHit(at(st), "lowpass", 900, .7, .2, .003, .2); }
    // stand-off: a single held tone, then the disarm and the stun
    if (from < T_DISARM) { const t0 = at(Math.max(from, 11.2)), t1 = at(T_DISARM);
      const o = this.osc("sine", 880), gg = g(0); gg.gain.setValueAtTime(0, t0); gg.gain.linearRampToValueAtTime(.03, t1 - .02); gg.gain.linearRampToValueAtTime(0, t1);
      o.connect(gg); gg.connect(this.verb); o.start(t0); o.stop(t1 + .05); }
    if (ok(T_HITGUN)) { const tt = at(T_HITGUN);
      noiseHit(tt, "bandpass", 2600, 1.5, .4, .001, .2, true);
      for (const [f, a] of [[1240, .05], [1873, .04], [2931, .03]]) tone(tt, "sine", f, a, .001, .9, true);
      const land = T_HITGUN + .7; if (ok(land)) { tone(at(land), "sine", 900, .04, .001, .2, true); noiseHit(at(land), "bandpass", 2000, 2, .08, .001, .08); } }
    if (ok(T_HITSTUN)) { const tt = at(T_HITSTUN);
      const o = this.osc("sawtooth", 140), lp = c.createBiquadFilter(); lp.type = "bandpass"; lp.frequency.value = 1800; lp.Q.value = 2;
      const gg = g(0); gg.gain.setValueAtTime(0, tt); gg.gain.linearRampToValueAtTime(.25, tt + .02); gg.gain.exponentialRampToValueAtTime(.001, tt + 1.6);
      const lfo = this.osc("square", 37), lg = g(70); lfo.connect(lg); lg.connect(o.frequency);
      o.connect(lp); lp.connect(gg); gg.connect(this.master); gg.connect(this.verb); o.start(tt); lfo.start(tt); o.stop(tt + 1.7); lfo.stop(tt + 1.7);
      for (let i = 0; i < 16; i++) noiseHit(tt + rnd(i + 90) * 1.4, "highpass", 5000, .7, .06, .001, .03); }
    if (ok(13.3)) { tone(at(13.3), "sine", 90, .5, .003, .3, false, 40); noiseHit(at(13.3), "lowpass", 700, .7, .3, .003, .3); }
  },
};

// ---------------------------------------------------------------- playback
const params = new URLSearchParams(location.search);
let story = parseFloat(params.get("t") || "0"), paused = params.has("pause"), started = false, last = 0;
function startPlayback() {
  if (started) return; started = true;
  document.getElementById("start").style.display = "none";
  Sound.init(); if (Sound.ctx) { Sound.ctx.resume(); Sound.play(story); }
  last = performance.now(); requestAnimationFrame(frame);
}
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); watchFps(now - last); last = now;
  if (!paused) { story += dt * rate(story); if (story >= END) { story = 0; Sound.play(0); } }
  render(story);
  requestAnimationFrame(frame);
}
function togglePause() { paused = !paused; if (Sound.ctx) { if (paused) Sound.ctx.suspend(); else Sound.ctx.resume(); } }
document.getElementById("start").addEventListener("click", startPlayback);
canvas.addEventListener("click", () => started && togglePause());
addEventListener("keydown", e => {
  if (!started) { if (e.code === "Space" || e.code === "Enter") startPlayback(); return; }
  if (e.code === "Space") togglePause();
  if (e.key === "r" || e.key === "R") { story = 0; paused = false; if (Sound.ctx) { Sound.ctx.resume(); Sound.play(0); } }
});
addEventListener("resize", () => render(story));
window.seek = t => { story = t; render(t); };
if (params.has("t") || params.has("nosound")) { document.getElementById("start").style.display = "none"; started = true; last = performance.now(); requestAnimationFrame(frame); }
else render(1.0);
} catch (e) { const el = document.getElementById("err"); el.style.display = "flex"; el.textContent = "Could not start: " + e.message; console.error(e); }