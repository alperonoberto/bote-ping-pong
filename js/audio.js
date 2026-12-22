// Sonidos sintetizados: madera, goma, red y un poco de feria.
let ctx, master, noise, volume = 0.7;
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = volume;
    master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
}
export function setVolume(v) { volume = v; if (master) master.gain.value = v; }
const on = () => ctx && ctx.state === 'running' && volume > 0;
function out(gain, dur, pan, at) {
  const g = ctx.createGain(), p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan || 0)) * 0.7;
  g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(gain, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
  g.connect(p).connect(master);
  return g;
}
function tone(gain, dur, type, f0, f1, pan, delay = 0) {
  const t = ctx.currentTime + delay, o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(out(gain, dur, pan, t)); o.start(t); o.stop(t + dur + 0.02);
}
function hiss(gain, dur, type, f, q, pan) {
  const t = ctx.currentTime, s = ctx.createBufferSource(), b = ctx.createBiquadFilter();
  s.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
  s.connect(b).connect(out(gain, dur, pan, t)); s.start(t, Math.random() * 0.5, dur + 0.02);
}
// Escala andaluza (mi frigio): el tono de cada golpe sube con la jugada
const SCALE = [330, 349, 415, 440, 494, 523, 587, 659, 698, 831, 880, 988, 1047, 1175, 1319];
export const sfx = {
  hit(k, q, duende, pan) {
    if (!on()) return;
    hiss(q ? 0.7 : 0.4, 0.05, 'bandpass', q ? 1500 : 1100, 1.6, pan); tone(q ? 0.5 : 0.32, 0.07, 'triangle', 900, 420, pan);
    if (k > 1) tone(0.12, 0.22, 'triangle', SCALE[Math.min(k - 2, SCALE.length - 1)], SCALE[Math.min(k - 2, SCALE.length - 1)], pan);
    if (duende) { hiss(0.7, 0.4, 'bandpass', 700, 0.7, pan); tone(0.4, 0.4, 'sawtooth', 160, 60, pan); }
  },
  table(pan) { if (on()) { tone(0.4, 0.05, 'sine', 1250, 780, pan); hiss(0.18, 0.03, 'highpass', 3000, 0.7, pan); } },
  floor(pan) { if (on()) tone(0.22, 0.07, 'sine', 420, 260, pan); },
  net() { if (on()) hiss(0.4, 0.16, 'lowpass', 900, 0.6, 0); },
  lamp() { if (on()) [659, 831, 988, 1319].forEach((f, i) => tone(0.22, 0.2, 'triangle', f, f, 0, i * 0.055)); },
  diana() { if (on()) { tone(0.3, 0.3, 'sine', 1760, 1760); tone(0.2, 0.4, 'sine', 2637, 2637, 0, 0.05); } },
  point(mine, big) { if (on()) (mine ? (big ? [440, 523, 659, 880, 1047] : [523, 659]) : [349, 330]).forEach((f, i) => tone(0.24, 0.24, 'triangle', f, f, 0, i * 0.08)); },
  end(mine) { if (on()) (mine ? [440, 523, 659, 698, 659, 880] : [440, 415, 349, 330]).forEach((f, i) => tone(0.28, 0.34, 'triangle', f, f, 0, i * 0.14)); },
  full() { if (on()) tone(0.3, 0.45, 'sawtooth', 220, 660); },
};
