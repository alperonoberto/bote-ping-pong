// node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Table, flip } from '../js/game.js';
import { makePath, posAt, landing, netCross } from '../js/ball.js';
import { TABLE, BOTE, MODES, DUENDE, LAMPS } from '../js/config.js';

const HW = TABLE.w / 2, HL = TABLE.l / 2;

test('todo golpe dirigido a la mesa libra la red y bota en el campo rival', () => {
  for (const T of [0.33, 0.41, 0.47, 0.64, 0.9]) for (const y of [0.8, 1, 1.3, 1.6]) for (const x of [-0.8, 0, 0.8]) for (const tx of [-0.7, 0, 0.7]) for (const top of [-1, 0, 1]) for (const side of [-1, 0, 1]) {
    const p = makePath({ x, y, z: 1.5 }, { tx, depth: 0.95, T, top, side }), at = JSON.stringify({ T, y, x, tx, top, side });
    assert.equal(p.res, 'in', at);
    const l = landing(p);
    assert.ok(l.z < 0 && l.z > -HL - 0.03 && Math.abs(l.x) < HW + 0.03, at);
    assert.ok(netCross(p).y > TABLE.h + TABLE.net, at);
    assert.ok(p.plan.t > l.t && p.plan.y > TABLE.h, 'golpeable tras el bote: ' + at);
  }
});
test('el saque bota primero en campo propio', () => {
  const p = makePath({ x: 0.3, y: 1, z: 1.47 }, { tx: -0.3, depth: 0.8, T: 0.62 }, true);
  assert.equal(p.res, 'in');
  assert.ok(posAt(p, p.segs[0].T).z > 0.5);
  assert.ok(landing(p).z < 0);
});
test('apuntar fuera es bola fuera', () => assert.equal(makePath({ x: 0, y: 1, z: 1.5 }, { tx: 1.2, depth: 0.9, T: 0.6 }).res, 'out'));

const solo = (mode = 'feria', fx = {}) => {
  const t = new Table({ host: true, mode, difficulty: 'normal' }, fx);
  t.enter({ name: 'Yo', color: 1, local: true });
  while (t.state !== 'serve') t.step(1 / 60, { x: 0, y: 1 });
  return t;
};
test('bote: crece, se multiplica y tiene tope; en clásico siempre es 1', () => {
  const t = solo();
  assert.equal(t.bote(), 1);
  t.k = BOTE.every; assert.equal(t.bote(), 2);
  t.lamps = [{ id: 'a', type: 'x2' }]; t.on({ e: 'lamp', side: 0, id: 'a', type: 'x2' });
  assert.equal(t.bote(), 4);
  t.on({ e: 'lamp', side: 0, id: 'b', type: 'mas3' }); assert.equal(t.bote(), 10);
  t.on({ e: 'lamp', side: 0, id: 'c', type: 'x3' }); assert.equal(t.bote(), BOTE.cap);
  t.state = 'play'; t.award(1, 'winner');
  assert.deepEqual(t.score, [0, BOTE.cap]);
  const c = solo('clasico'); c.k = 40; assert.equal(c.bote(), 1);
  assert.equal(c.lamps.length, 0);
});
test('bonificaciones: a quién afectan y cuánto duran', () => {
  const t = solo();
  t.on({ e: 'lamp', side: 0, id: 'a', type: 'encoge' });
  assert.ok(t.sizeOf(1) < 1 && t.sizeOf(0) === 1, 'encoge al rival');
  t.on({ e: 'lamp', side: 0, id: 'b', type: 'grande' });
  assert.ok(t.sizeOf(0) > 1);
  for (let i = 0; i < 3; i++) { t.state = 'play'; t.award(0, 'winner'); }
  assert.equal(t.sizeOf(0), 1); assert.equal(t.sizeOf(1), 1);
  // El salvavidas devuelve un fallo y se gasta
  const u = solo(); let saves = 0;
  u.fx = { hit: (e) => { saves += !!e.wall; } };
  u.server = 1; u.settled = true; u.eff[0].muro = 1;
  u.on({ e: 'hit', side: 1, n: u.n, k: 1, path: makePath({ x: 0, y: 1, z: 1.5 }, { tx: 0.5, depth: 0.9, T: 0.6 }) });
  for (let i = 0; i < 120 && !saves; i++) u.step(1 / 60, { x: 1.2, y: 1.7 });
  assert.equal(saves, 1); assert.equal(u.eff[0].muro, 0);
});
test('duende: tres golpes clavados lo cargan y el siguiente fuerte lo gasta', () => {
  const t = solo(), path = makePath({ x: 0, y: 1, z: 1.5 }, { tx: 0, depth: 0.9, T: 0.6 });
  for (let k = 1; k <= 5; k += 2) t.on({ e: 'hit', side: 0, n: t.n, k, path, q: 2 });
  assert.equal(t.duende[0], DUENDE);
  t.on({ e: 'hit', side: 0, n: t.n, k: 7, path, q: 1, d: 1 });
  assert.equal(t.duende[0], 0); assert.equal(t.plus, BOTE.duende);
});
test('el botón a tiempo da golpe fuerte y el efecto sigue al gesto', () => {
  const t = solo(); let ev;
  t.state = 'play'; t.fx = { hit: (e) => { ev = e; } };
  t.rackets[0].vx = 2; t.press = t.time - 0.05;
  t.playerHit(0, 0, 0, { x: 0, y: 1, z: 1.5 });
  assert.equal(ev.q, 2);
  assert.ok(landing(ev.path).x > 0.3, 'gesto a la derecha, bola a la derecha');
});

// Una sala completa en memoria: anfitrión e invitados con mensajes serializados y retardo
function room(n, lag = 0.05) {
  const net = [], copy = (m) => JSON.parse(JSON.stringify(m)), clients = new Map();
  let now = 0;
  const send = (fn) => net.push([now + lag, fn]);
  const hostLink = { broadcast: (m, ex) => { const c = copy(m); for (const [id, t] of clients) if (id !== ex) send(() => t.fromHost(c)); }, fast: (m) => hostLink.broadcast(m) };
  const host = new Table({ host: true, mode: 'clasico' }, {}, hostLink);
  host.enter({ name: 'P1', local: true });
  for (let i = 2; i <= n; i++) {
    const p = host.enter({ name: 'P' + i }), l = { send: (m) => { const c = copy(m); send(() => host.fromClient(p.id, c)); }, fast: (m) => l.send(m) };
    const t = new Table({ host: false }, {}, l);
    t.restore(copy(host.snapshot()), p.id);
    clients.set(p.id, t);
  }
  const all = [host, ...clients.values()];
  const play = (seconds, each) => {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1 / 60;
      for (let j = 0; j < net.length;) if (net[j][0] <= now) net.splice(j, 1)[0][1](); else j++;
      for (const t of all) {
        const s = t.mySide, pl = s >= 0 ? t.planFor(s) : null, key = t.n + ':' + t.k;
        if (t.key !== key) { t.key = key; t.off = Math.random() < 0.3 ? 0.6 : 0; }
        t.step(1 / 60, { x: pl ? pl.x + t.off : 0, y: pl ? pl.y : 1, press: t.state === 'serve' && t.server === s });
      }
      if (each?.()) return true;
    }
    return false;
  };
  return { host, clients: [...clients.values()], play };
}
test('sala de tres: marcadores iguales y quien gana se queda en la mesa', () => {
  const { host, clients, play } = room(3);
  let winner = 0, loser = 0;
  assert.ok(play(600, () => { if (host.state === 'end' && !winner) { const s = host.score[0] > host.score[1] ? 0 : 1; winner = host.seats[s]; loser = host.seats[1 - s]; } return winner && host.state === 'serve'; }), 'la partida termina');
  assert.ok(host.seats.includes(winner), 'quien gana se queda');
  assert.ok(!host.seats.includes(loser) && host.queue.includes(loser), 'quien pierde va a la cola');
  play(1);
  play(8);
  play(20, () => host.state === 'serve' && host.time - host.serveAt > 0.2 && host.time - host.serveAt < 0.4);
  for (const c of clients) { assert.deepEqual(c.seats, host.seats); assert.deepEqual(c.score, host.score); }
});
test('si alguien se va, le sustituye el siguiente o un bot', () => {
  const { host, play } = room(3);
  play(3);
  host.leave(host.seats[1]);
  assert.equal(host.queue.length, 0); assert.ok(!host.who(1).bot);
  host.leave(host.seats[1]);
  assert.ok(host.who(1).bot);
  const { host: h2 } = room(1);
  assert.ok(h2.who(1).bot);
  h2.enter({ name: 'Llega' });
  assert.ok(!h2.who(1).bot, 'una persona desplaza al bot');
  assert.equal([...h2.people.values()].filter((p) => p.bot).length, 0);
});
test('bots: las partidas terminan y nadie rompe el marcador', () => {
  for (const mode of Object.keys(MODES)) for (let i = 0; i < 4; i++) {
    let end = false; const seen = new Set();
    const t = new Table({ host: true, mode, difficulty: 'dificil' }, { end: () => { end = true; }, lamp: (e) => seen.add(e.type) });
    t.seat();
    for (let k = 0; k < 60 * 1500 && !end; k++) t.step(1 / 60);
    assert.ok(end); assert.ok(Math.max(...t.score) >= MODES[mode].to);
    assert.ok([...seen].every((l) => LAMPS[l]));
    if (mode === 'clasico') assert.ok(Math.abs(t.score[0] - t.score[1]) >= 2);
  }
});
test('flip es su propia inversa', () => assert.deepEqual(flip(flip({ x: 1, y: 2, z: 3 })), { x: 1, y: 2, z: 3 }));
