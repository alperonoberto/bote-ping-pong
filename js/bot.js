// Bot: calcula dónde llegará la bola, se equivoca un poco según su nivel y elige a qué apuntar.
import { AREA, REACH, DUENDE, LAMP_BOX, PLANE, clamp, lerp } from './config.js';

const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 0.87;

export class Bot {
  constructor(table, side, d) { this.t = table; this.s = side; this.d = d; this.goal = { x: 0, y: 1.05 }; this.wait = 1; }

  onServe() { this.goal = { x: (Math.random() - 0.5) * 0.8, y: 1.08 }; this.wait = 0.9 + Math.random() * 0.7; }
  serve() {
    if (this.t.time - this.t.serveAt < this.wait || this.t.settled) return;
    this.t.settled = true;
    this.t.hit(this.s, { tx: (Math.random() - 0.5) * 1.1 * this.d.aim, depth: 0.8, T: 0.62, top: 0, side: (Math.random() - 0.5) * this.d.aim });
  }

  onHit(ev) {
    if (ev.side === this.s) { this.goal = { x: (Math.random() - 0.5) * 0.3, y: 1.05 }; this.at = 0; return; }
    const plan = this.t.planFor(this.s);
    if (!plan) return;
    // Cuanto más rara o rápida es la bola, más falla
    const seg = ev.path.segs[ev.path.bounce];
    let e = this.d.err * (1 + Math.abs(seg.ax) * 0.14 + (ev.q || 0) * 0.16 + (ev.d ? 0.55 : 0) + Math.min(this.t.k, 30) * 0.026);
    if (ev.path.w) e *= 1.35;
    if (ev.path.gh) e *= 1.3;
    this.goal = { x: plan.x + gauss() * e, y: plan.y + gauss() * e * 1.1 };
    this.at = this.t.time + 0.1 + Math.random() * 0.08;
  }

  think(dt) {
    const R = this.t.rackets[this.s];
    if (this.at && this.t.time < this.at) return;
    const dx = this.goal.x - R.x, dy = this.goal.y - R.y, l = Math.hypot(dx, dy);
    const v = Math.min(l * 9, this.d.speed) * dt;
    if (l > 0.001) { R.x = clamp(R.x + (dx / l) * v, -AREA.x, AREA.x); R.y = clamp(R.y + (dy / l) * v, AREA.y0, AREA.y1); }
  }

  strike(b) {
    const T = this.t, d = this.d, s = this.s;
    const strong = Math.random() < d.strong, perfect = strong && Math.random() < d.perfect;
    const duende = strong && T.rules.extras && T.duende[s] >= DUENDE;
    const foe = T.rackets[1 - s];
    // Lejos del rival, a la diana o a un farolillo
    let tx = Math.sign(foe.x || Math.random() - 0.5) * (0.15 + Math.random() * 0.45); // foe.x está en su propio espejo
    let depth = strong ? 1.05 : 0.86, time = duende ? 0.33 : perfect ? 0.41 : strong ? 0.48 : 0.64;
    if (T.rules.extras && Math.random() < d.aim * 0.6) {
      const lamp = T.lamps[(Math.random() * T.lamps.length) | 0], D = T.diana;
      if (lamp && !strong) {
        const lx = s === 0 ? lamp.x : -lamp.x;
        // recta desde la bola que pasa por el farolillo, prolongada hasta el bote
        const want = lx + ((lx - b.x) / PLANE) * depth;
        if (Math.abs(want) < 0.72) { tx = want; time = lerp(0.62, 0.72, (lamp.y - 1.1) / 0.25); }
      } else if (D && D.side !== s) { tx = -D.x; depth = D.z; }
    }
    if (Math.random() < 0.012 + (strong ? 0.02 : 0)) tx += Math.sign(tx || 1) * 0.45; // a veces se pasa
    const spin = clamp((Math.random() - 0.5) * 2 * d.aim, -1, 1);
    T.hit(s, { tx: clamp(tx, -1.1, 1.1), depth, T: time, top: strong ? 0.4 : (Math.random() - 0.4) * 0.5, side: strong ? spin : spin * 0.5 }, { from: b, q: perfect ? 2 : strong ? 1 : 0, d: duende });
  }
}
export { REACH, LAMP_BOX };
