// Board sounds made with Web Audio (no sound files to download)
import { settings } from './store.js?v=202612232019';

let ctx = null;
const ac = () => {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
};
// A short knock: filtered noise burst plus a low thump
function knock(freq = 900, gain = 0.5, dur = 0.08) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 1.2;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
  const o = a.createOscillator();
  const og = a.createGain();
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(60, t + 0.07);
  og.gain.setValueAtTime(gain * 0.5, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
  o.connect(og).connect(a.destination);
  o.start(t);
  o.stop(t + 0.09);
}
function tone(freqs, dur = 0.12, type = 'sine', gain = 0.12, gap = 0.09) {
  const a = ac();
  if (!a) return;
  freqs.forEach((fr, i) => {
    const t = a.currentTime + i * gap;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = type;
    o.frequency.value = fr;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  });
}
const play = (fn) => { if (settings.sound) try { fn(); } catch { /* audio not available */ } };

export const sounds = {
  move: () => play(() => knock(1100, 0.55)),
  capture: () => play(() => { knock(700, 0.8, 0.1); setTimeout(() => knock(1300, 0.35), 35); }),
  check: () => play(() => { knock(900, 0.6); tone([880], 0.15, 'triangle', 0.08); }),
  castle: () => play(() => { knock(1000, 0.5); setTimeout(() => knock(1100, 0.45), 90); }),
  start: () => play(() => tone([523, 659, 784], 0.14, 'triangle', 0.1)),
  end: () => play(() => tone([784, 659, 523], 0.2, 'triangle', 0.1, 0.13)),
  win: () => play(() => tone([523, 659, 784, 1047], 0.18, 'triangle', 0.11)),
  notify: () => play(() => tone([988, 1319], 0.12, 'sine', 0.1)),
  good: () => play(() => tone([660, 990], 0.12, 'sine', 0.12, 0.08)),
  bad: () => play(() => tone([300, 220], 0.18, 'sawtooth', 0.05, 0.1)),
  lowTime: () => play(() => tone([1200], 0.06, 'square', 0.05)),
};
// Picks the right sound for a chess.js move object
export function moveSound(mv, inCheck) {
  if (inCheck) sounds.check();
  else if (mv.flags && (mv.flags.includes('k') || mv.flags.includes('q'))) sounds.castle();
  else if (mv.captured) sounds.capture();
  else sounds.move();
}
