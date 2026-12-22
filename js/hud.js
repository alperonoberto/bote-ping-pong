// Marcador. Los nombres entran siempre como texto.
import { LAMPS, DUENDE, BOTE } from './config.js';
import { iconURL } from './icons.js';

const $ = (id) => document.getElementById(id);
export const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
const set = (n, v) => { if (n._v !== v) { n._v = v; n.textContent = v; } };
export const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const icons = {};
export function token(type) {
  const t = el('i', undefined, 'token');
  t.style.setProperty('--c', hex(LAMPS[type].color));
  t.style.backgroundImage = `url(${(icons[type] ??= iconURL(type))})`;
  return t;
}

export class Hud {
  constructor() { this.t = 0; this.pop = 0; }
  show(on) { $('hud').hidden = !on; }
  shout(big, small = '', time = 1.1) { $('shout').replaceChildren(big, ...(small ? [el('small', small)] : [])); this.t = time; this.pop = 1; }
  hush() { this.t = 0; }
  hint(t) { $('hint').hidden = !t; if (t) set($('hint'), t); }

  update(t, dt) {
    const a = t.mySide === 1 ? 1 : 0;
    [['me', a], ['foe', 1 - a]].forEach(([id, s]) => {
      const box = $(id), p = t.who(s);
      set(box.querySelector('.name'), p?.name || '');
      set(box.querySelector('b'), t.score[s]);
      box.classList.toggle('serving', t.server === s && t.state !== 'end');
      const pips = box.querySelector('.pips');
      pips.hidden = !t.rules.extras;
      pips.classList.toggle('full', t.duende[s] >= DUENDE);
      [...pips.children].forEach((i, k) => i.classList.toggle('on', k < t.duende[s]));
      const key = JSON.stringify(t.eff[s]), fx = box.querySelector('.fx');
      if (fx._k !== key) {
        fx._k = key;
        fx.replaceChildren(...Object.entries(t.eff[s]).filter(([, n]) => n > 0).map(([k, n]) => { const w = el('span'); w.append(token(k), el('em', n)); w.title = LAMPS[k].name; return w; }));
      }
    });
    const n = t.bote(), box = $('bote');
    box.hidden = !t.rules.extras;
    const b = box.querySelector('b');
    if (b._v !== n) { if (b._v < n) b.animate([{ scale: 1.5 }, { scale: 1 }], { duration: 260, easing: 'ease-out' }); set(b, n); }
    box.className = n >= BOTE.cap ? 'max' : n >= 6 ? 'hot' : '';
    this.t -= dt; this.pop *= Math.exp(-12 * dt);
    $('shout').style.opacity = Math.min(1, Math.max(0, this.t * 5));
    $('shout').style.scale = 1 + this.pop * 0.25;
  }
}
