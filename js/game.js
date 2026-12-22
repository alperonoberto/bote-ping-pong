// Una mesa con su sala: asientos, cola, marcador, bote y bonificaciones.
// El anfitrión lleva el marcador y los premios. Cada jugador decide si llega a su bola.
import { TABLE, BALL_R, REACH, PLANE, AREA, MODES, BOTE, DUENDE, TIMING, LAMPS, LAMP_BOX, DIANA_R, BOTS, COLORS, clamp, lerp } from './config.js';
import { makePath, posAt, netCross, landing } from './ball.js';
import { Bot } from './bot.js';

const SEND = 1 / 30;
const r3 = (v) => Math.round(v * 1000) / 1000;
const pick = (a) => a[(Math.random() * a.length) | 0];
const noEffects = () => ({ grande: 0, encoge: 0, loca: 0, fantasma: 0, lenta: 0, muro: 0 });
export const flip = (p) => ({ ...p, x: -p.x, z: -p.z });

const newRacket = () => ({ x: 0, y: 1, z: PLANE, vx: 0, vy: 0, tx: 0, ty: 1, trail: [], size: 1 });

export class Table {
  constructor({ host, mode = 'feria', difficulty = 'normal', demo = false }, fx = {}, link = null) {
    this.host = host; this.fx = fx; this.link = link; this.demo = demo;
    this.mode = mode; this.difficulty = difficulty;
    this.people = new Map();
    this.queue = [];
    this.seats = [0, 0];
    this.time = 0; this.nextId = 1; this.jobs = []; this.sendT = 0;
    this.meId = 0;
    this.rackets = [newRacket(), newRacket()];
    this.bots = [null, null];
    this.press = -9;
    this.clear();
  }

  clear() {
    this.state = 'wait';
    this.score = [0, 0]; this.eff = [noEffects(), noEffects()]; this.duende = [0, 0];
    this.n = 0; this.k = 0; this.plus = 0; this.mult = 1; this.server = 0;
    this.path = null; this.pt = 0; this.rate = 1; this.by = 0; this.lamps = []; this.diana = null; this.settled = false;
    this.best = 0;
  }

  get rules() { return MODES[this.mode]; }
  get mySide() { return this.seats.indexOf(this.meId); }
  who(side) { return this.people.get(this.seats[side]); }
  owns(side) { const p = this.who(side); return !!p && (p.id === this.meId || (this.host && p.bot)); }
  bote() { return this.rules.extras ? Math.min(BOTE.cap, (1 + Math.floor(this.k / BOTE.every) + this.plus) * this.mult) : 1; }
  sizeOf(side) { return (this.eff[side].grande ? 1.55 : 1) * (this.eff[side].encoge ? 0.66 : 1); }
  later(dt, fn) { const n = this.n; this.jobs.push({ at: this.time + dt, fn, n }); }

  // ---------- Personas (anfitrión) ----------
  enter({ name, color, bot, local }) {
    const used = new Set([...this.people.values()].map((p) => p.color));
    const p = { id: this.nextId++, name, bot: !!bot, wins: 0, ping: 0, color: color !== undefined && !used.has(color) ? color : COLORS.find((c) => !used.has(c)) ?? pick(COLORS) };
    if (local) this.meId = p.id;
    this.emit({ e: 'person', p });
    if (!bot) { this.queue.push(p.id); this.seat(); }
    return p;
  }
  leave(id) {
    if (!this.people.has(id)) return;
    this.emit({ e: 'gone', id });
    this.queue = this.queue.filter((q) => q !== id);
    if (this.seats.includes(id)) { this.seats[this.seats.indexOf(id)] = 0; this.seat(); }
  }
  // Sienta a quien espera. Si falta gente, juega un bot
  seat() {
    let changed = false;
    for (let s = 0; s < 2; s++) {
      const p = this.who(s);
      if (p && !(p.bot && this.queue.length)) continue;
      changed = true;
      if (p) this.emit({ e: 'gone', id: p.id });
      this.seats[s] = this.queue.shift() || this.addBot();
    }
    if (changed) this.startMatch();
  }
  addBot() {
    const d = BOTS[this.difficulty];
    const taken = [...this.people.values()].map((p) => p.name);
    const name = taken.includes(d.name) ? pick(Object.values(BOTS).map((b) => b.name).filter((n) => !taken.includes(n))) : d.name;
    return this.enter({ name, bot: true }).id;
  }
  startMatch() {
    this.jobs = [];
    this.emit({ e: 'match', seats: this.seats, mode: this.mode, server: (Math.random() * 2) | 0 });
    this.jobs.push({ at: this.time + (this.demo ? 0.5 : 1.8), fn: () => this.nextRally(), n: 0 });
  }
  nextRally() {
    const lamps = this.lamps.filter((l) => l.ttl > 0);
    if (this.rules.extras && lamps.length < 2 && Math.random() < 0.6) lamps.push(this.newLamp(lamps));
    const total = this.n;
    this.emit({ e: 'serve', n: this.n + 1, side: (this.first + Math.floor(total / 2)) % 2, lamps, diana: this.rules.extras ? this.newDiana() : null });
  }
  newLamp(have = []) {
    const list = Object.entries(LAMPS).filter(([k]) => !have.some((l) => l.type === k));
    let r = Math.random() * list.reduce((t, [, l]) => t + l.weight, 0);
    const type = (list.find(([, l]) => (r -= l.weight) <= 0) || list[0])[0];
    let x = r3((Math.random() * 2 - 1) * 0.55);
    if (have.some((l) => Math.abs(l.x - x) < 0.42)) x = r3(-Math.sign(have[0].x || 1) * (0.25 + Math.random() * 0.3));
    return { id: Math.random().toString(36).slice(2, 7), type, x, y: r3(1.13 + Math.random() * 0.17), ttl: 3 };
  }
  newDiana() {
    // z relativa al campo de `side`: distancia al centro
    return { side: (Math.random() * 2) | 0, x: r3((Math.random() * 2 - 1) * 0.5), z: r3(0.6 + Math.random() * 0.5) };
  }

  // ---------- Sucesos ----------
  emit(ev, except) { this.on(ev); this.link?.broadcast?.(ev, except); }

  on(ev) {
    switch (ev.e) {
      case 'person': this.people.set(ev.p.id, { ...ev.p }); this.fx.person?.(ev.p); break;
      case 'gone': { const p = this.people.get(ev.id); this.people.delete(ev.id); if (p) this.fx.gone?.(p); break; }
      case 'match': {
        this.clear();
        this.seats = [...ev.seats]; this.mode = ev.mode; this.first = this.server = ev.server;
        this.rackets = [newRacket(), newRacket()];
        this.bots = [0, 1].map((s) => (this.host && this.who(s)?.bot ? new Bot(this, s, BOTS[this.difficulty]) : null));
        this.fx.match?.(this);
        break;
      }
      case 'serve':
        this.state = 'serve'; this.n = ev.n; this.k = 0; this.plus = 0; this.mult = 1; this.server = ev.side;
        this.path = null; this.settled = false; this.serveAt = this.time; this.lamps = ev.lamps; this.diana = ev.diana; this.press = -9;
        this.bots.forEach((b) => b?.onServe());
        this.fx.serve?.(this);
        break;
      case 'hit': this.onHit(ev); break;
      case 'lamp': this.onLamp(ev); break;
      case 'newlamp': this.lamps.push(ev.lamp); this.fx.newlamp?.(ev.lamp); break;
      case 'diana': this.plus += BOTE.diana; this.diana = null; this.fx.diana?.(ev, this); break;
      case 'point': {
        this.state = 'point'; this.settled = true;
        this.score = ev.score;
        for (const e of this.eff) for (const k of ['grande', 'encoge']) if (e[k]) e[k]--;
        for (const l of this.lamps) l.ttl--;
        this.best = Math.max(this.best, this.k);
        this.fx.point?.(ev, this);
        break;
      }
      case 'end': this.state = 'end'; { const p = this.who(ev.side); if (p) p.wins++; } this.fx.end?.(ev, this); break;
    }
  }

  onHit(ev) {
    const s = ev.side, E = this.eff[s];
    this.state = 'play'; this.k = ev.k; this.by = s; this.path = ev.path; this.pt = 0; this.settled = false; this.lastSeg = 0;
    if (ev.path.w && E.loca) E.loca--;
    if (ev.path.gh && E.fantasma) E.fantasma--;
    if (ev.wall) E.muro = 0;
    if (ev.slow) this.eff[1 - s].lenta = Math.max(0, this.eff[1 - s].lenta - 1);
    if (this.rules.extras) {
      if (ev.d) { this.duende[s] = 0; this.plus += BOTE.duende; } else if (ev.q === 2) this.duende[s] = Math.min(DUENDE, this.duende[s] + 1);
    }
    // Quien golpea ve su bola algo más lenta: así la respuesta llega cuando la bola alcanza al rival
    this.rate = 1;
    if (this.link && s === this.mySide && !this.who(1 - s)?.bot) {
      const lag = ((this.who(0)?.ping || 0) + (this.who(1)?.ping || 0)) / 1000, T = ev.path.plan?.t || ev.path.end;
      this.rate = T / (T + Math.min(lag, 0.45));
    }
    this.bots.forEach((b) => b?.onHit(ev));
    this.fx.hit?.(ev, this);
    if (this.host) this.judge(ev);
  }

  // El anfitrión programa lo que va a ocurrir con esta bola
  judge(ev) {
    const n = this.n, k = this.k, s = ev.side, same = () => this.n === n && this.k >= k && this.state === 'play';
    if (ev.path.res !== 'in') {
      this.later(Math.min(ev.path.end, 1.1), () => { if (same() && this.k === k) this.award(1 - s, ev.path.res); });
      return;
    }
    this.later(ev.path.end + 2.2, () => { if (same() && this.k === k) this.award(s, 'winner'); });
    if (!this.rules.extras) return;
    const c = netCross(ev.path);
    if (c) for (const l of this.lamps) {
      const lx = s === 0 ? l.x : -l.x;
      if (Math.abs(c.x - lx) < LAMP_BOX.rx && Math.abs(c.y - l.y) < LAMP_BOX.ry) this.later(c.t, () => { if (same() && this.lamps.includes(l)) this.emit({ e: 'lamp', side: s, id: l.id, type: l.type }); });
    }
    const d = landing(ev.path), D = this.diana;
    if (D && D.side === 1 - s && Math.hypot(-d.x - D.x, -d.z - D.z) < DIANA_R) this.later(d.t, () => { if (same() && this.diana === D) this.emit({ e: 'diana', side: s }); });
    if (k > 1 && k % 3 === 0 && this.lamps.length < 2) this.later(0.1, () => { if (same()) this.emit({ e: 'newlamp', lamp: this.newLamp(this.lamps) }); });
  }

  onLamp(ev) {
    this.lamps = this.lamps.filter((l) => l.id !== ev.id);
    const L = LAMPS[ev.type];
    if (ev.type === 'x2' || ev.type === 'x3') this.mult = Math.min(BOTE.maxMult, this.mult * (ev.type === 'x2' ? 2 : 3));
    else if (ev.type === 'mas3') this.plus += 3;
    else this.eff[L.rival ? 1 - ev.side : ev.side][ev.type] = L.uses;
    this.fx.lamp?.(ev, L, this);
  }

  award(side, why) {
    if (this.state !== 'play') return;
    const amount = this.bote();
    const score = [...this.score];
    score[side] += amount;
    this.emit({ e: 'point', side, amount, why, score, k: this.k });
    const { to, extras } = this.rules, lead = score[side] - score[1 - side];
    if (score[side] >= to && (extras || lead >= 2)) {
      this.later(1.6, () => {
        this.emit({ e: 'end', side });
        this.later(this.demo ? 2 : 7, () => {
          // Rey de la mesa: quien gana se queda y quien pierde va al final de la cola
          const loser = this.who(1 - side);
          if (this.queue.length && loser && !loser.bot) { this.queue.push(loser.id); this.seats[1 - side] = this.queue.shift(); }
          this.startMatch();
        });
      });
    } else this.later(this.demo ? 1.2 : 1.9, () => this.nextRally());
  }

  // Mensajes de un invitado
  fromClient(id, m) {
    const side = this.seats.indexOf(id);
    if (m.e === 'r') { if (side >= 0) this.moveRemote(side, m.r); return; }
    if (side < 0) return;
    if (m.e === 'hit') {
      const ok = m.n === this.n && m.side === side && m.path && Array.isArray(m.path.segs) && m.path.segs.length < 7 && m.path.segs.every((s) => Object.values(s).every(Number.isFinite))
        && ((this.state === 'serve' && this.server === side && m.k === 1) || (this.state === 'play' && this.by !== side && m.k === this.k + 1));
      if (ok) this.emit(m, id);
    } else if (m.e === 'miss') {
      if (m.n === this.n && m.k === this.k && this.state === 'play' && this.by !== side) this.award(this.by, m.why === 'double' ? 'double' : 'winner');
    }
  }
  fromHost(m) {
    if (m.e === 'rr') { for (const [s, r] of m.l) if (!this.owns(s)) this.moveRemote(s, r); return; }
    if (m.e === 'pings') { for (const [id, v] of m.l) { const p = this.people.get(id); if (p) p.ping = v; } return; }
    this.on(m);
  }
  moveRemote(side, r) {
    if (!Array.isArray(r) || !r.every(Number.isFinite)) return;
    const k = this.rackets[side];
    k.tx = clamp(r[0], -2, 2); k.ty = clamp(r[1], 0.3, 2.2); k.tz = clamp(r[2], 0.2, 2);
  }

  snapshot() {
    return { people: [...this.people.values()], seats: this.seats, mode: this.mode, first: this.first, n: this.n, k: this.k, state: this.state, score: this.score, server: this.server, lamps: this.lamps, diana: this.diana, eff: this.eff, duende: this.duende, plus: this.plus, mult: this.mult };
  }
  restore(w, id) {
    this.meId = id;
    this.people = new Map(w.people.map((p) => [p.id, p]));
    Object.assign(this, { seats: w.seats, mode: w.mode, first: w.first, n: w.n, k: w.k, score: w.score, server: w.server, lamps: w.lamps, diana: w.diana, eff: w.eff, duende: w.duende, plus: w.plus, mult: w.mult });
    this.state = w.state === 'play' ? 'point' : w.state;
    this.fx.match?.(this);
  }

  // ---------- Golpear ----------
  hit(side, shot, extra = {}) {
    const R = this.rackets[side], serve = this.state === 'serve', E = this.eff[side];
    const from = extra.from || { x: R.x, y: R.y, z: R.z };
    if (serve) { from.y = Math.max(from.y, TABLE.h + 0.16); from.x = clamp(from.x, -0.7, 0.7); from.z = PLANE - 0.05; }
    const pace = Math.max(0.72, 1 - this.k * 0.011);
    const slow = this.rules.extras && this.eff[1 - side].lenta > 0;
    const path = makePath({ x: r3(from.x), y: r3(from.y), z: r3(from.z) }, { ...shot, T: shot.T * (serve ? 1 : pace) * (slow ? 1.4 : 1), loca: E.loca > 0, ghost: E.fantasma > 0 }, serve);
    const ev = { e: 'hit', side, n: this.n, k: this.k + 1, path, q: extra.q || 0 };
    if (extra.d) ev.d = 1;
    if (extra.wall) ev.wall = 1;
    if (slow) ev.slow = 1;
    if (this.host) this.emit(ev); else { this.link.send(ev); this.on(ev); }
  }

  // Traduce el gesto de la persona en un golpe
  playerHit(side, dx, dy, from) {
    const R = this.rackets[side], serve = this.state === 'serve';
    const d = this.time - this.press, off = Math.hypot(dx, dy);
    const strong = !serve && d <= TIMING.strong, perfect = strong && d <= TIMING.perfect && off < 0.72;
    const duende = strong && this.rules.extras && this.duende[side] >= DUENDE;
    this.press = -9;
    let tx = 0.6 * Math.tanh(R.vx / 1.5) + 0.26 * dx;
    tx += Math.sign(R.vx) * Math.max(0, Math.abs(R.vx) - 3.4) * 0.1; // un gesto desbocado la manda fuera
    if (strong && off > 0.85) tx += (Math.random() - 0.5) * 0.7; // golpe fuerte con el canto
    let top = clamp(R.vy / 2.2, -1, 1);
    if (strong) top = Math.max(top, 0.3);
    const cut = !strong && top < -0.35;
    this.hit(side, {
      tx, top, side: clamp(R.vx / 3, -1, 1) * (duende ? 1.4 : 1),
      depth: cut ? 0.5 : strong ? 1.06 : 0.86,
      T: duende ? 0.33 : perfect ? 0.41 : strong ? 0.47 : cut ? 0.74 : 0.64,
    }, { from, q: perfect ? 2 : strong ? 1 : 0, d: duende });
  }
  wallHit(side, b) {
    this.hit(side, { tx: (Math.random() - 0.5) * 0.6, depth: 0.8, T: 0.72, top: 0, side: 0 }, { from: { x: clamp(b.x, -1, 1), y: Math.max(b.y, 0.95), z: b.z }, wall: true });
  }

  // Bola vista desde el lado `side`
  ballFor(side) {
    if (!this.path) return null;
    const p = posAt(this.path, this.pt);
    return side === this.by ? p : flip(p);
  }
  planFor(side) {
    const p = this.path?.plan;
    return p && this.by !== side ? { ...flip(p), t: p.t } : null;
  }

  // ---------- Bucle ----------
  step(dt, input) {
    this.time += dt;
    for (let s = 0; s < 2; s++) {
      const R = this.rackets[s];
      R.size = lerp(R.size, this.sizeOf(s), 1 - Math.exp(-10 * dt));
      const plan = this.planFor(s);
      const wantZ = plan && this.state === 'play' ? clamp(plan.z, 0.35, PLANE) : PLANE;
      if (s === this.mySide && input) { R.tx = input.x; R.ty = input.y; if (input.press) { this.press = this.time; input.press = false; } } else if (this.bots[s]) this.bots[s].think(dt);
      const mine = this.owns(s), f = 1 - Math.exp(-(mine ? 38 : 20) * dt);
      if (!this.bots[s]) { R.x = lerp(R.x, clamp(R.tx, -AREA.x, AREA.x), f); R.y = lerp(R.y, clamp(R.ty, AREA.y0, AREA.y1), f); }
      R.z = lerp(R.z, mine ? wantZ : R.tz ?? PLANE, 1 - Math.exp(-11 * dt));
      // Velocidad del gesto en los últimos 70 ms
      R.trail.push([this.time, R.x, R.y]);
      while (R.trail.length > 2 && R.trail[0][0] < this.time - 0.07) R.trail.shift();
      const a = R.trail[0], span = this.time - a[0];
      if (span > 0.012) { R.vx = (R.x - a[1]) / span; R.vy = (R.y - a[2]) / span; }
    }
    if (this.path && this.state !== 'serve') {
      this.pt += dt * this.rate;
      this.bounces();
      const r = 1 - this.by;
      if (this.state === 'play' && !this.settled && this.owns(r) && this.path.res === 'in' && this.pt >= this.path.plan.t) this.receive(r);
    } else if (this.state === 'serve' && this.owns(this.server)) this.serving(this.server);
    if (this.host) {
      const due = this.jobs.filter((j) => j.at <= this.time);
      if (due.length) { this.jobs = this.jobs.filter((j) => j.at > this.time); for (const j of due) j.fn(); }
    }
    this.sendT += dt;
    if (this.link && this.sendT >= SEND) {
      this.sendT %= SEND;
      const pack = (s) => { const R = this.rackets[s]; return [r3(R.x), r3(R.y), r3(R.z)]; };
      if (this.host) this.link.fast({ e: 'rr', l: [0, 1].map((s) => [s, pack(s)]) });
      else if (this.mySide >= 0) this.link.fast({ e: 'r', r: pack(this.mySide) });
    }
  }

  bounces() {
    let t = 0;
    for (let i = 0; i < this.path.segs.length; i++) {
      t += this.path.segs[i].T;
      if (i >= this.lastSeg && this.pt >= t) {
        this.lastSeg = i + 1;
        const p = posAt(this.path, t - 0.0001);
        this.fx.bounce?.(this.by === 0 ? p : flip(p), this.path.segs[i].b, this);
      }
    }
  }

  receive(side) {
    const b = this.ballFor(side), R = this.rackets[side], s = this.sizeOf(side);
    const dx = (b.x - R.x) / (REACH.x * s), dy = (b.y - R.y) / (REACH.y * s);
    if (dx * dx + dy * dy <= 1) {
      this.settled = true;
      if (this.bots[side]) this.bots[side].strike(b); else this.playerHit(side, dx, dy, b);
      return;
    }
    if (this.pt < this.path.plan.t + 0.085) return; // un pequeño margen para llegar tarde
    this.settled = true;
    if (this.eff[side].muro > 0) { this.wallHit(side, b); return; }
    if (this.host) this.award(this.by, 'winner'); else this.link.send({ e: 'miss', n: this.n, k: this.k });
  }

  serving(side) {
    if (this.bots[side]) return this.bots[side].serve();
    if (this.settled) return;
    if (this.time - this.press < 0.1 || this.time - this.serveAt > 9) { this.settled = true; this.playerHit(side, 0, 0); }
  }
}
export { BALL_R };
