import * as THREE from "three";
import { OrbitControls } from "./lib/OrbitControls.js";
import { ELEMENTS, MOLECULES } from "./data.js";

const $ = s => document.querySelector(s);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const phone = matchMedia("(max-width: 760px)");

// One colour per element, used for its atoms and for its strands in the branches
const COLORS = { H: "#f1ede2", O: "#d8392f", C: "#565a61", N: "#3f68d6", S: "#e8bf28", Cl: "#3fae4c", Na: "#9556c9", Ca: "#2fa8a4", Fe: "#c56a2b" };
const RADII = { H: .34, C: .5, N: .48, O: .47, S: .62, Cl: .6, Na: .68, Ca: .74, Fe: .62 };
// Formulas written the way chemists usually write them
const WRITTEN = { CON2H4: "CO(NH2)2", C2H6O: "C2H5OH", C2H4O2: "CH3COOH", C4H8O2: "CH3COOC2H5", C2H5NO2: "NH2CH2COOH" };

// Wide screens have room for a wider crown
const SPREAD = innerWidth / innerHeight > 1.3 ? 1.38 : 1;

// ---------- Graph ----------
const nodes = new Map();
for (const e of ELEMENTS) nodes.set(e.id, { ...e, element: true, parents: [], has: new Set([e.id]), level: 0 });
for (const m of MOLECULES) nodes.set(m.id, { ...m, has: new Set(m.atoms.map(a => a[0])), level: 1 + Math.max(...m.parents.map(p => nodes.get(p).level)) });
for (const n of nodes.values()) { n.pos = V(n.at[0] * SPREAD, n.at[1], n.at[2]); n.children = [...nodes.values()].filter(m => m.parents.includes(n.id)); }
const top = Math.max(...[...nodes.values()].map(n => n.level));

const sub = s => s.replace(/([A-Za-z)])(\d+)/g, "$1<sub>$2</sub>");
const formula = id => sub(WRITTEN[id] || id);
const equation = s => s.split(" ").map(w => /[A-Z]/.test(w) ? formula(w) : w).join(" ");

// ---------- Scene ----------
const canvas = $("#view");
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); }
catch (e) { $("#message").hidden = false; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 1, 400);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = !still;
controls.minDistance = 8;
controls.maxPolarAngle = Math.PI * .52;
const sky = new THREE.HemisphereLight("#ffffff", "#8fa07c", 1);
const sun = new THREE.DirectionalLight("#fff3df", 1);
sun.position.set(-16, 44, 34);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 30, bottom: -30, near: 5, far: 110 });
sun.shadow.bias = -.0006;
sun.shadow.normalBias = .05;
sun.target.position.set(0, 14, 0);
scene.add(sky, sun, sun.target);

// Repeatable pseudo-random numbers, so the tree looks the same on every visit
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

// Bark: long vertical ridges drawn into a bump map
function barkTexture() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#888"; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) {
    const v = rnd() * 255 | 0, x = rnd() * 128, y = rnd() * 256, h = 14 + rnd() * 60;
    g.fillStyle = `rgba(${v},${v},${v},.45)`;
    for (const dy of [0, -256]) g.fillRect(x, y + dy, 1 + rnd() * 4, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const bark = barkTexture();

// ---------- Branches ----------
// Every element a parent passes on to its child is one strand. Strands of all parents
// first run in their own bundle and then twist together below the child.
const strands = [];  // { mesh, from, to, el }
const Z = V(0, 0, 1);

function bundleOffset(i, n, angle, frame) {
  if (n === 1) return V(0, 0, 0);
  const r = .23 / Math.sin(Math.PI / n) * .92, a = i / n * Math.PI * 2 + angle;
  return frame.u.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(frame.v, Math.sin(a) * r);
}
function frameAt(curve, t) {
  const d = curve.getTangentAt(t), u = V(0, 0, 0).crossVectors(d, Z).normalize();
  return { u, v: V(0, 0, 0).crossVectors(d, u) };
}
const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

for (const child of nodes.values()) {
  if (child.element) continue;
  const parents = child.parents.map(id => nodes.get(id));
  const end = child.pos.clone().add(V(0, -.3, 0));
  // Meeting point: below the child, leaning towards its parents
  const lean = parents.reduce((s, p) => s.add(p.pos), V(0, 0, 0)).divideScalar(parents.length).sub(end);
  const join = end.clone().add(V(THREE.MathUtils.clamp(lean.x * .18, -1.4, 1.4), -2.7, lean.z * .12));
  const list = parents.flatMap(p => [...p.has].filter(el => child.has.has(el)).map(el => ({ p, el })));
  const shared = new THREE.CubicBezierCurve3(join, join.clone().add(V(0, 1, 0)), end.clone().add(V(0, -1, 0)), end);
  for (const p of parents) {
    const own = list.filter(s => s.p === p);
    const k = p.children.indexOf(child), spread = (k - (p.children.length - 1) / 2) * .22;
    const start = p.pos.clone().add(V(spread, p.element ? -1.2 : -.4, -.25));
    const dir = join.clone().sub(start), flat = V(dir.x, 0, dir.z), reach = flat.length();
    flat.normalize();
    const side = p.element ? 1.5 : Math.min(3.4, 1.7 + reach * .16);
    const lift = dir.y * (p.element ? .55 : .3);
    const path = new THREE.CubicBezierCurve3(
      start,
      start.clone().addScaledVector(flat, side).add(V(0, lift, -.9)),
      join.clone().add(V(-flat.x * Math.min(1.4, reach * .15), -Math.max(1.6, dir.y * .38), 0)),
      join);
    const lenA = path.getLength(), lenB = shared.getLength();
    for (const s of own) {
      const i = own.indexOf(s), j = list.indexOf(s), pts = [];
      const nA = Math.max(14, Math.round(lenA * 2.4)), nB = 10;
      for (let q = 0; q < nA; q++) {
        const t = q / nA, f = frameAt(path, t), mix = smooth((t - .62) / .38);
        const a = bundleOffset(i, own.length, t * lenA * .55, f);
        // Shared twist continues backwards from the meeting point, so there is no kink
        const b = bundleOffset(j, list.length, (t - 1) * lenA * .5, f);
        pts.push(path.getPointAt(t).add(a.lerp(b, mix)));
      }
      for (let q = 0; q <= nB; q++) {
        const t = q / nB, f = frameAt(shared, t);
        pts.push(shared.getPointAt(t).add(bundleOffset(j, list.length, t * lenB * .5, f)));
      }
      if (p.element) {
        // Root that spreads out into the grass
        const a = -Math.PI / 2 + (k + .5 + i) * 2.4, l = 1.5 + rnd() * 1.3;
        pts.unshift(...[1, .7, .4].map(r => start.clone().add(V(Math.cos(a) * l * r, -.35 * r - .1, Math.sin(a) * l * r))));
      }
      strands.push(makeStrand(pts, own.length === 1 ? .27 : .24, s.el, p, child));
    }
  }
}

function makeStrand(pts, radius, el, from, to) {
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal"), length = curve.getLength();
  const steps = Math.round(length * 5), sides = 8;
  const geo = new THREE.TubeGeometry(curve, steps, radius, sides);
  // Uneven thickness makes the tubes look grown
  const pos = geo.attributes.position, nor = geo.attributes.normal, phase = rnd() * 9;
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.floor(i / (sides + 1)), bump = radius * (.16 * Math.sin(ring * .8 + phase) + .1 * Math.sin(ring * 2.1 + (i % (sides + 1)) * Math.PI / 2));
    pos.setXYZ(i, pos.getX(i) + nor.getX(i) * bump, pos.getY(i) + nor.getY(i) * bump, pos.getZ(i) + nor.getZ(i) * bump);
  }
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * length / 3);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: COLORS[el], roughness: .85, bumpMap: bark, bumpScale: 2.4 }));
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return { mesh, from, to, el, curve, length, count: geo.index.count };
}

// ---------- Leaves ----------
const leafGeo = new THREE.BufferGeometry();
leafGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, .27, .36, .07, 0, .85, -.1, -.27, .36, .07, 0, .38, -.04], 3));
leafGeo.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]);
leafGeo.computeVertexNormals();
const leaves = [];
for (const s of strands) {
  const n = Math.round(s.length * .9), dummy = new THREE.Object3D(), tint = new THREE.Color();
  const mesh = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .7 }), n);
  for (let i = 0; i < n; i++) {
    const t = .3 + rnd() * .55, d = s.curve.getTangentAt(t);
    const out = V(rnd() - .5, rnd() - .35, rnd() - .5).normalize();
    out.addScaledVector(d, .5 - out.dot(d)).normalize();
    dummy.position.copy(s.curve.getPointAt(t)).addScaledVector(out, .15);
    dummy.quaternion.setFromUnitVectors(V(0, 1, 0), out);
    dummy.rotateY(rnd() * 6);
    dummy.scale.setScalar(.6 + rnd() * .5);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, tint.setHSL(.25 + rnd() * .06, .5, .3 + rnd() * .12));
  }
  mesh.castShadow = true;
  scene.add(mesh);
  leaves.push({ ...s, mesh });
}

// ---------- Shelves, atoms and molecules ----------
const wood = new THREE.MeshStandardMaterial({ color: "#c39a68", roughness: .7 });
const rim = new THREE.MeshStandardMaterial({ color: "#5d4330", roughness: .95, bumpMap: bark, bumpScale: 2 });
const ball = new THREE.SphereGeometry(1, 28, 20), stick = new THREE.CylinderGeometry(1, 1, 1, 12);
const atomMat = {};
for (const el in COLORS) atomMat[el] = new THREE.MeshStandardMaterial({ color: COLORS[el], roughness: .32 });
const stickMat = new THREE.MeshStandardMaterial({ color: "#a9afb8", roughness: .45 });

function addMesh(parent, geo, mat) {
  const m = new THREE.Mesh(geo, mat.clone());
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function buildMolecule(n, group) {
  const pts = n.atoms.map(a => V(a[1], a[2], a[3]));
  const half = Math.max(...pts.map(p => p.length())) + .5;
  const scale = (.72 + .2 * half) / half;
  for (const [i, a] of n.atoms.entries()) {
    const m = addMesh(group, ball, atomMat[a[0]]);
    m.position.copy(pts[i]);
    m.scale.setScalar(RADII[a[0]]);
  }
  for (const [a, b, order] of n.bonds) {
    const d = pts[b].clone().sub(pts[a]), side = V(0, 0, 0).crossVectors(d, Z).normalize();
    for (let k = 0; k < order; k++) {
      const m = addMesh(group, stick, stickMat), r = order > 1 ? .085 : .12;
      m.position.copy(pts[a]).addScaledVector(d, .5).addScaledVector(side, (k - (order - 1) / 2) * .27);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
      m.scale.set(r, d.length(), r);
    }
  }
  if (n.crystal) group.rotation.set(.35, .6, 0);
  group.scale.setScalar(scale);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  group.position.y = -box.min.y + .12;
  return Math.max(.95, (box.max.x - box.min.x) * .46);
}
for (const n of nodes.values()) {
  n.group = new THREE.Group();
  n.group.position.copy(n.pos);
  n.model = new THREE.Group();
  n.group.add(n.model);
  let r = 1.05;
  if (n.element) {
    const m = addMesh(n.model, ball, atomMat[n.id]);
    m.scale.setScalar(.95);
    m.position.y = .95;
  } else r = buildMolecule(n, n.model);
  const plate = addMesh(n.group, new THREE.CylinderGeometry(r, r, .1, 40), wood);
  plate.position.y = -.03;
  const edge = addMesh(n.group, new THREE.CylinderGeometry(r * 1.03, r * .9, .24, 40), rim);
  edge.position.y = -.2;
  n.height = new THREE.Box3().setFromObject(n.model).getSize(V(0, 0, 0)).y;
  n.group.traverse(o => { if (o.isMesh) o.userData.node = n; });
  scene.add(n.group);
}

// ---------- Ground ----------
const ground = new THREE.Mesh(new THREE.CircleGeometry(46, 72), new THREE.MeshStandardMaterial({ roughness: 1, transparent: true }));
{
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d"), f = g.createRadialGradient(128, 128, 50, 128, 128, 127);
  f.addColorStop(0, "#fff"); f.addColorStop(1, "#000");
  g.fillStyle = f; g.fillRect(0, 0, 256, 256);
  ground.material.alphaMap = new THREE.CanvasTexture(c);
}
ground.rotation.x = -Math.PI / 2;
ground.scale.set(SPREAD, .62, 1);
ground.receiveShadow = true;
scene.add(ground);
const blade = new THREE.ConeGeometry(.045, .55, 3);
blade.translate(0, .27, 0);
const grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ roughness: 1 }), 5000);
{
  const o = new THREE.Object3D();
  for (let i = 0; i < 5000; i++) {
    const a = rnd() * 6.283, r = Math.sqrt(rnd());
    o.position.set(Math.cos(a) * r * 27 * SPREAD, 0, Math.sin(a) * r * 12);
    o.rotation.set((rnd() - .5) * .7, rnd() * 3, (rnd() - .5) * .7);
    o.scale.setScalar((.5 + rnd() * .8) * (1.25 - r * .7));
    o.updateMatrix();
    grass.setMatrixAt(i, o.matrix);
  }
}
grass.receiveShadow = true;
scene.add(grass);

// ---------- Labels ----------
for (const n of nodes.values()) {
  const b = document.createElement("button");
  b.type = "button";
  b.innerHTML = `<b>${formula(n.id)}</b><span>${n.name}</span>`;
  b.setAttribute("aria-label", `${n.name}, ${WRITTEN[n.id] || n.id}`);
  b.addEventListener("click", () => select(n));
  $("#labels").append(b);
  n.label = b;
}

// ---------- Camera ----------
const home = { target: V(0, 15.6, 0), pos: V(0, 0, 0) };
let width = 1, height = 1, moved = false, flight = null, dirty = true;
function resize() {
  width = innerWidth; height = innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  // Fit the tree: about 45 units wide and 38 high
  const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(19.2 / t, (phone.matches ? 21.5 : 22.5 * SPREAD) / t / camera.aspect) + 3;
  home.pos.set(0, 19, dist);
  controls.maxDistance = dist * 1.4;
  if (!moved && !selected) { camera.position.copy(home.pos); controls.target.copy(home.target); }
  dirty = true;
}
function flyTo(pos, target) {
  if (still) { camera.position.copy(pos); controls.target.copy(target); dirty = true; return; }
  flight = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), pos, target };
}

// ---------- Selection ----------
let selected = null;
// A molecule lights up everything it is made from; an element lights up everything that contains it
function related(n) {
  const on = new Set([n]);
  if (n.element) { for (const m of nodes.values()) if (m.has.has(n.id)) on.add(m); }
  else (function up(m) { for (const id of m.parents) { const p = nodes.get(id); if (!on.has(p)) { on.add(p); up(p); } } })(n);
  return on;
}
function fade(mesh, on) {
  mesh.material.transparent = !on;
  mesh.material.opacity = on ? 1 : .09;
  mesh.material.depthWrite = on;
  mesh.material.needsUpdate = true;
  mesh.castShadow = on;
}
function highlight() {
  const on = selected && related(selected);
  for (const s of [...strands, ...leaves])
    fade(s.mesh, !on || (on.has(s.from) && on.has(s.to) && (!selected.element || s.el === selected.id)));
  for (const n of nodes.values()) {
    const lit = !on || on.has(n);
    n.group.traverse(o => { if (o.isMesh) fade(o, lit); });
    n.label.classList.toggle("on", n === selected);
    n.label.classList.toggle("off", !lit);
  }
  renderer.shadowMap.needsUpdate = true;
  dirty = true;
}
const chips = list => `<div class="chips">${list.map(n =>
  `<button type="button" data-id="${n.id}">${n.element ? `<i style="background:${COLORS[n.id]}"></i>` : ""}${formula(n.id)} ${n.name}</button>`).join("")}</div>`;

function select(n, fly = true) {
  finishGrowth();
  if (selected) selected.model.rotation.y = selected.crystal ? .6 : 0;
  selected = n;
  document.body.classList.toggle("open", !!n);
  const card = $("#card");
  card.hidden = !n;
  if (n) {
    card.innerHTML = `<button id="close" type="button" aria-label="Close">×</button><h2>${formula(n.id)}</h2><div class="name">${n.name}</div>` + (n.element
      ? `<p>The lit strands show every molecule on this tree that contains ${n.name.toLowerCase()}.</p><h3>Joins up to form</h3>${chips(n.children)}<a class="btn" href="../#${n.id}">Open in the periodic table</a>`
      : `<p>${n.info}</p><h3>Reaction</h3><p class="eq">${equation(n.eq)}</p><h3>Made from</h3>${chips(n.parents.map(p => nodes.get(p)))}` +
        (n.children.length ? `<h3>Can become</h3>${chips(n.children)}` : "") +
        (n.crystal || n.id === "Fe2O3" ? `<p class="note">${n.crystal ? "The model shows a tiny piece of the crystal, which repeats in every direction." : "The model shows one simplified unit. Real rust is a large crystal."}</p>` : ""));
    card.scrollTop = 0;
    if (fly) {
      // Shift the view so the molecule is not hidden behind the card
      // An element keeps the whole tree in view, since its strands reach everywhere
      const d = n.element ? home.pos.z * (phone.matches ? 1 : 1.12) : 30, view = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const target = n.element ? home.target.clone() : n.pos.clone().add(V(0, -1.5, 0));
      if (phone.matches) target.y -= view * (n.element ? .12 : .2); else target.x += view * camera.aspect * .11;
      flyTo(target.clone().add(V(0, 3, d)), target);
      moved = true;
    }
  }
  $("#reset").hidden = !moved;
  history.replaceState(null, "", n ? "#" + n.id : location.pathname + location.search);
  highlight();
}
$("#card").addEventListener("click", ev => {
  if (ev.target.closest("#close")) { const n = selected; select(null); n.label.focus({ preventScroll: true }); return; }
  const chip = ev.target.closest("[data-id]");
  if (chip) { select(nodes.get(chip.dataset.id)); $("#close").focus({ preventScroll: true }); }
});
$("#reset").addEventListener("click", () => {
  select(null);
  moved = false;
  $("#reset").hidden = true;
  flyTo(home.pos.clone(), home.target.clone());
});
addEventListener("keydown", ev => { if (ev.key === "Escape" && selected) { const n = selected; select(null); n.label.focus({ preventScroll: true }); } });
addEventListener("hashchange", () => { const n = nodes.get(location.hash.slice(1)); if (n && n !== selected) select(n); });

// A click that was not a drag picks the model under the pointer
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let down = null;
canvas.addEventListener("pointerdown", ev => { down = [ev.clientX, ev.clientY]; canvas.classList.add("drag"); });
addEventListener("pointerup", ev => {
  canvas.classList.remove("drag");
  if (!down || ev.target !== canvas || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 6) { down = null; return; }
  down = null;
  mouse.set(ev.clientX / width * 2 - 1, 1 - ev.clientY / height * 2);
  ray.setFromCamera(mouse, camera);
  const hit = ray.intersectObjects([...nodes.values()].map(n => n.group), true).find(h => h.object.material.opacity === 1);
  select(hit ? hit.object.userData.node : null);
});
controls.addEventListener("start", () => { flight = null; moved = true; $("#reset").hidden = false; });
controls.addEventListener("change", () => { dirty = true; });

// ---------- Theme ----------
function setTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.dataset.theme = theme;
  $("#theme").setAttribute("aria-checked", String(dark));
  sky.intensity = dark ? 2 : 2.3;
  sky.color.set(dark ? "#ccd6ea" : "#ffffff");
  sun.intensity = dark ? 2.6 : 2.9;
  sun.color.set(dark ? "#e6ebff" : "#fff1da");
  ground.material.color.set(dark ? "#33502f" : "#8fb66a");
  grass.material.color.set(dark ? "#47703a" : "#7fae52");
  dirty = true;
}
setTheme(document.documentElement.dataset.theme);
$("#theme").addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  setTheme(theme);
  try { localStorage.setItem("elements-theme", theme); } catch {}
});

// ---------- Growing animation ----------
let growth = 0;  // seconds; Infinity when finished
const STEP = .75;
function grow(sec) {
  for (const s of strands) {
    // A strand starts once its parent has appeared and arrives just before its child does
    const t0 = .2 + s.from.level * STEP, t1 = .2 + s.to.level * STEP;
    s.mesh.geometry.setDrawRange(0, Math.floor(s.count / 48 * smooth((sec - t0) / (t1 - t0))) * 48);
  }
  for (const l of leaves) l.mesh.visible = sec > .2 + l.to.level * STEP;
  for (const n of nodes.values()) {
    const k = smooth((sec - n.level * STEP) / .4);
    n.group.scale.setScalar(Math.max(.001, k));
    n.label.style.visibility = k > .9 ? "" : "hidden";
  }
  renderer.shadowMap.needsUpdate = true;
  dirty = true;
}
function finishGrowth() { if (growth !== Infinity) { growth = Infinity; grow(1e6); } }

// ---------- Frame loop ----------
const p = V(0, 0, 0);
function placeLabels() {
  const dist = camera.position.distanceTo(controls.target);
  for (const n of nodes.values()) {
    p.copy(n.pos).add(V(0, -.42, 0)).project(camera);
    const hidden = p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2;
    n.label.style.display = hidden ? "none" : "";
    if (hidden) continue;
    const depth = camera.position.distanceTo(n.pos);
    const s = THREE.MathUtils.clamp(Math.pow(dist / depth, 1.2), .75, 1.25);
    n.label.style.transform = `translate(${((p.x + 1) / 2 * width).toFixed(1)}px, ${((1 - p.y) / 2 * height).toFixed(1)}px) translateX(-50%) scale(${s.toFixed(3)})`;
    n.label.style.zIndex = n === selected ? 150 : Math.round(120 - Math.min(110, depth));
  }
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  if (growth !== Infinity) { growth += dt; if (growth > .8 + top * STEP) finishGrowth(); else grow(growth); }
  if (flight) {
    flight.t = Math.min(1, flight.t + dt / .9);
    const e = smooth(flight.t);
    camera.position.lerpVectors(flight.p0, flight.pos, e);
    controls.target.lerpVectors(flight.t0, flight.target, e);
    if (flight.t === 1) flight = null;
    dirty = true;
  }
  if (selected && !still) { selected.model.rotation.y += dt * .5; dirty = true; }
  controls.update();
  if (!dirty) return;
  dirty = false;
  renderer.render(scene, camera);
  placeLabels();
}
addEventListener("resize", resize);
resize();
if (still) finishGrowth();
const linked = nodes.get(location.hash.slice(1));
if (linked) select(linked);
requestAnimationFrame(frame);
