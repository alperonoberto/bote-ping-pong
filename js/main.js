// Arranque, menús, entrada y bucle.
import { MODES, BOTS, COLORS, LAMPS, MAX_PEOPLE, PLANE, clamp } from './config.js';
import { Table } from './game.js';
import { View } from './view.js';
import { Hud, el, hex, token } from './hud.js';
import { sfx, unlock, setVolume } from './audio.js';
import { HostLink, ClientLink, joinOrHost, quickMatch, newCode, cleanCode, isPublic } from './net.js';

const $ = (id) => document.getElementById(id);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const conf = { name: '', vol: 0.7, guide: true, mode: 'feria', difficulty: 'normal', color: COLORS[0] };
try { Object.assign(conf, JSON.parse(localStorage.getItem('bote') || '{}')); } catch { /* sin almacenamiento */ }
if (!MODES[conf.mode]) conf.mode = 'feria';
if (!BOTS[conf.difficulty]) conf.difficulty = 'normal';
if (!COLORS.includes(conf.color)) conf.color = COLORS[0];
const save = () => { try { localStorage.setItem('bote', JSON.stringify(conf)); } catch { /* sin almacenamiento */ } };
const myName = () => conf.name.trim() || 'Jugador';

let view;
try { view = new View($('game')); } catch (e) {
  $$('[data-screen]').forEach((s) => { s.hidden = s.dataset.screen !== 'error'; });
  $('errtitle').textContent = 'Tu navegador no puede mostrar gráficos 3D';
  $('errtext').textContent = 'Activa la aceleración por hardware (WebGL) y recarga la página.';
  $$('[data-screen=error] button')[0].onclick = () => location.reload();
  throw e;
}
const hud = new Hud();
let table = null, link = null, mode = 'menu', paused = false, attempt = 0, screen = 'home', back = 'home';

// ---------- Entrada ----------
const ptr = { x: innerWidth / 2, y: innerHeight * 0.6, touch: false, id: null };
const input = { x: 0, y: 1, press: false };
const active = () => mode === 'play' && !paused;
const cv = $('game');
cv.addEventListener('pointerdown', (e) => {
  unlock();
  if (!active()) return;
  ptr.touch = e.pointerType === 'touch';
  if (!ptr.touch) { ptr.x = e.clientX; ptr.y = e.clientY; input.press = true; return; }
  if (ptr.id === null) { ptr.id = e.pointerId; ptr.x = e.clientX; ptr.y = e.clientY; if (table.state === 'serve') input.press = true; } else input.press = true;
});
addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' ? e.pointerId !== ptr.id : false) return;
  ptr.touch = e.pointerType === 'touch';
  ptr.x = e.clientX; ptr.y = e.clientY;
});
const lift = (e) => { if (e.pointerId === ptr.id) ptr.id = null; };
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    if (active()) pause();
    else if (screen === 'pause') resume();
    else if (['how', 'settings'].includes(screen)) go(back);
    else if (['solo', 'host', 'join', 'error'].includes(screen)) go('home');
  }
  if (e.code === 'Space' && active()) { input.press = true; e.preventDefault(); }
});

function readInput() {
  const s = table.mySide;
  if (s < 0 || !active()) { input.press = false; return; }
  const R = table.rackets[s], p = view.aim(ptr.x, ptr.y - (ptr.touch ? 80 : 0), R.z);
  input.x = p.x; input.y = p.y;
  if (ptr.touch && table.state === 'play') { // en táctil, deslizar hacia arriba es un golpe fuerte
    const plan = table.planFor(s), left = plan ? plan.t - table.pt : 1;
    if (left > 0 && left < 0.11 && R.vy > 1.5) input.press = true;
  }
}

// ---------- Sucesos → imagen, sonido, mensajes ----------
let notice = null;
const quiet = () => mode !== 'play';
const xOf = (s, x) => (s === view.side ? x : -x) / 1.2;
const mine = (s) => table && s === table.mySide;
const WHY = { out: 'Bola fuera', net: 'A la red', winner: 'No llega', double: 'Doble bote' };
const fx = {
  person(p) { if (!quiet() && !p.bot && p.id !== table?.meId && table?.meId) notice = { t: 2.5, text: `${p.name} entra en la sala` }; listPeople(); },
  gone(p) { if (!quiet() && link && !p.bot) notice = { t: 2.5, text: `${p.name} sale de la sala` }; listPeople(); },
  match(t) {
    view.match(t);
    if (quiet()) return;
    const a = t.mySide === 1 ? 1 : 0;
    hud.shout(`${t.who(a)?.name} contra ${t.who(1 - a)?.name}`, `Gana quien llegue a ${t.rules.to}`, 1.7);
    listPeople();
  },
  serve(t) { if (!quiet() && !t.demo) hud.hush(); },
  hit(ev, t) {
    view.hit(ev);
    if (quiet()) return;
    sfx.hit(ev.k, ev.q, ev.d, xOf(ev.side, t.rackets[ev.side].x));
    if (ev.d) hud.shout('¡Duende!', '', 0.8);
    else if (ev.wall) hud.shout('¡Salvada!', '', 0.8);
    else if (ev.q === 2 && mine(ev.side)) { hud.shout('Clavada', t.rules.extras && t.duende[ev.side] === 3 ? 'Raqueta encendida: el próximo golpe fuerte lleva duende' : '', 0.6); if (t.duende[ev.side] === 3) sfx.full(); }
  },
  bounce(p, kind) { view.bounce(p, kind); if (!quiet()) { if (kind === 1) sfx.table(xOf(0, p.x)); else if (kind === 2) sfx.net(); else sfx.floor(xOf(0, p.x)); } },
  lamp(ev, L, t) {
    view.confetti(view.ball.position.x, 1.25, 0, 36, [L.color, 0xfff1d2, 0xffc928]);
    if (quiet()) return;
    sfx.lamp();
    hud.shout(L.name, L.text ? '' : `${t.who(ev.side)?.name}: ${L.hint}`, 1.3);
  },
  diana() { view.confetti(view.ball.position.x, 0.8, view.ball.position.z, 20, [0xc8283c, 0xfff1d2]); if (!quiet()) { sfx.diana(); hud.shout('Diana', 'Bote +1', 0.8); } },
  point(ev, t) {
    if (ev.amount >= 6) view.confetti(0, 1.1, ev.side === view.side ? 0.9 : -0.9, 30 + ev.amount * 6, [0xe2352f, 0xffc928, 0x2fae66, 0x3f7fd8, 0xfff1d2], 1.4);
    if (quiet()) return;
    const me = mine(ev.side), seat = t.mySide >= 0;
    sfx.point(me || !seat, ev.amount >= 6);
    const n = t.rules.extras ? ` +${ev.amount}` : '';
    hud.shout((me ? (ev.amount >= 6 ? '¡Menudo bote!' : 'Punto tuyo') : `Punto de ${t.who(ev.side)?.name}`) + n, `${WHY[ev.why]}${ev.k > 5 ? `, tras ${ev.k} golpes` : ''}`, 1.6);
  },
  end(ev, t) {
    view.confetti(0, 1.6, 0.4, 160, [0xe2352f, 0xffc928, 0x2fae66, 0x3f7fd8, 0xfff1d2], 1.8);
    if (quiet()) return;
    const me = mine(ev.side);
    sfx.end(me || t.mySide < 0);
    hud.shout(me ? '¡Has ganado!' : `Gana ${t.who(ev.side)?.name}`, `${Math.max(...t.score)} a ${Math.min(...t.score)}. Jugada más larga: ${t.best} golpes`, 6.4);
  },
};

// ---------- Partidas ----------
// En línea, que el móvil no apague la pantalla
let lock = null;
async function awake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* no disponible */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && link) awake(); });
function dispose() {
  if (!link) { lock?.release?.().catch?.(() => {}); lock = null; } link?.close(); link = null; table = null; }
function attract() {
  dispose();
  mode = 'menu'; paused = false;
  hud.show(false);
  document.body.classList.remove('playing');
  table = new Table({ host: true, mode: 'feria', difficulty: 'dificil', demo: true }, fx);
  table.seat();
}
function begin() {
  mode = 'play'; paused = false;
  hud.show(true); hud.hint('');
  $('menu').hidden = true;
  document.body.classList.add('playing');
}
function startSolo() {
  dispose();
  begin();
  table = new Table({ host: true, mode: conf.mode, difficulty: conf.difficulty }, fx);
  table.enter({ name: myName(), color: conf.color, local: true });
}
function hostTable(l, m) {
  dispose();
  begin();
  link = l;
  const t = (table = new Table({ host: true, mode: m, difficulty: 'normal' }, fx, l));
  t.enter({ name: myName(), color: conf.color, local: true });
  // Otra persona reabrió la sala mientras esta pestaña estaba congelada: se vuelve a entrar como invitado
  l.onUsurped = () => { if (link === l) relay(l); };
  awake();
  l.on = {
    join(h) {
      const all = [...t.people.values()].filter((p) => !p.bot);
      if (all.length >= MAX_PEOPLE) return { refuse: 'full' };
      let name = String(h.name || '').trim().slice(0, 14) || 'Jugador';
      const used = new Set([...t.people.values()].map((p) => p.name));
      for (let i = 2, base = name; used.has(name); i++) name = base + ' ' + i;
      const p = t.enter({ name, color: COLORS.includes(h.color) ? h.color : undefined });
      return { id: p.id, welcome: t.snapshot() };
    },
    message: (id, msg) => t.fromClient(id, msg),
    leave: (id) => t.leave(id),
    pings: (list) => t.fromHost({ e: 'pings', l: list }),
  };
}
function clientTable(l) {
  dispose();
  begin();
  link = l;
  table = new Table({ host: false }, fx, l);
  table.restore(l.welcome.w, l.welcome.id);
  l.attach(table);
  l.onLost = () => relay(l);
  awake();
}
// Si se va quien abrió la sala, otra persona la reabre con el mismo código
async function relay(old) {
  const t = table, my = ++attempt, was = paused;
  const ids = [...t.people.values()].filter((p) => !p.bot).map((p) => p.id).sort((a, b) => a - b);
  const turn = Math.max(0, ids.slice(1).indexOf(t.meId));
  old.close();
  hud.shout('Se ha ido quien abrió la sala', 'Reabriéndola', 20);
  try {
    await new Promise((r) => setTimeout(r, 500 + turn * 1500));
    if (my !== attempt) return;
    const l = await joinOrHost(old.code, { name: myName(), color: conf.color }, 8, true);
    if (my !== attempt) { l.close(); return; }
    if (l.host) hostTable(l, t.mode); else clientTable(l);
    if (was) pause();
  } catch { if (my === attempt) problem('timeout'); }
}

const ERRORS = {
  empty: ['Esa sala no existe', 'Comprueba el código y pide a quien la creó que tenga el juego abierto en pantalla.'],
  full: ['La sala está llena', 'Caben 8 personas. Prueba con una partida rápida o crea otra sala.'],
  version: ['Versiones distintas', 'Tenéis versiones diferentes del juego. Recargad la página los dos.'],
  signal: ['No hay conexión con el servicio de salas', 'Revisa tu internet y vuelve a intentarlo. Contra un bot puedes jugar sin conexión.'],
  timeout: ['No se ha podido conectar', 'No funciona ni la conexión directa ni el repetidor. Comprobad los dos que tenéis internet y que la sala sigue abierta en pantalla, y volved a intentarlo.'],
  browser: ['Este navegador no permite jugar en línea', 'Usa una versión reciente de Chrome, Edge, Firefox o Safari.'],
};
function problem(code) {
  if (mode === 'play') attract();
  const [a, b] = ERRORS[code] || ERRORS.timeout;
  $('errtitle').textContent = a; $('errtext').textContent = b;
  go('error');
}
const STATUS = {
  relay: 'La conexión directa tarda. Probando por un repetidor.',
  waiting: 'La sala aún no responde. Si quien la creó ha salido a mandar el código, tiene que volver a la página del juego. Seguimos intentándolo; comprueba también que el código sea correcto.',
};
async function online(title, text, fn) {
  unlock();
  const my = ++attempt;
  $('waittitle').textContent = title; $('waittext').textContent = text;
  go('wait');
  try {
    const l = await fn((t) => { if (my === attempt) $('waittext').textContent = t; });
    if (my !== attempt) { l.close(); return null; }
    return l;
  } catch (e) { if (my === attempt) problem(e.code); return null; }
}
const hello = () => ({ name: myName(), color: conf.color });
$('startsolo').onclick = () => { unlock(); startSolo(); };
$('quick').onclick = async () => {
  const l = await online('Buscando mesa', 'Si no hay nadie, se abre una mesa: juegas con un bot hasta que llegue alguien.', () => quickMatch(hello()));
  if (l) { if (l.host) hostTable(l, 'feria'); else clientTable(l); }
};
$('starthost').onclick = async () => {
  const l = await online('Creando sala', 'Un momento.', () => HostLink.open(newCode()));
  if (l) { hostTable(l, conf.mode); pause(); }
};
$('startjoin').onclick = async () => {
  const code = cleanCode($('code').value);
  if (!code) { $('code').focus(); return; }
  const l = await online('Entrando en la sala ' + code, 'Un momento.', (say) => ClientLink.open(code, hello(), { patience: 45000, status: (s) => say(STATUS[s]) }));
  if (l) clientTable(l);
};
$('code').onkeydown = (e) => { if (e.key === 'Enter') $('startjoin').click(); };
$('cancel').onclick = () => { attempt++; go('home'); };

function pause() {
  paused = true;
  hud.show(false);
  document.body.classList.remove('playing');
  $('pausetitle').textContent = link ? (isPublic(link.code) ? 'Mesa pública' : 'Sala abierta') : 'Pausa';
  $('invite').hidden = !link;
  if (link) { $('roomcode').textContent = link.code; listPeople(); }
  $('copy').textContent = !location.protocol.startsWith('http') ? 'Copiar código' : canShare ? 'Enviar enlace' : 'Copiar enlace';
  go('pause');
}
function resume() { paused = false; hud.show(true); $('menu').hidden = true; document.body.classList.add('playing'); input.press = false; }
$('menubtn').onclick = pause;
$('resume').onclick = () => { unlock(); resume(); };
$('exit').onclick = () => { attempt++; attract(); go('home'); };
const canShare = !!navigator.share && matchMedia('(pointer: coarse)').matches;
$('copy').onclick = async () => {
  let text = link.code;
  if (location.protocol.startsWith('http')) {
    const u = new URL(location.href), sig = u.searchParams.get('signal');
    u.search = ''; u.hash = '';
    if (sig) u.searchParams.set('signal', sig);
    u.searchParams.set('sala', link.code);
    text = u.href;
  }
  if (canShare && text.startsWith('http')) { // el menú de compartir no congela la página como cambiar de aplicación
    try { await navigator.share({ title: 'Bote', text: `Te reto al ping pong. Código: ${link.code}`, url: text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copiado'; } catch { $('copy').textContent = text; }
};
function listPeople() {
  if (!link || !table) return;
  $('people').replaceChildren(...[...table.people.values()].map((p) => {
    const li = el('li'), dot = el('i'), seat = table.seats.includes(p.id);
    dot.style.background = hex(p.color);
    li.append(dot, p.name, el('small', [seat ? 'en la mesa' : 'en la cola', p.wins ? `${p.wins} ${p.wins === 1 ? 'victoria' : 'victorias'}` : ''].filter(Boolean).join(', ')));
    return li;
  }));
}

// ---------- Menú ----------
function go(name) {
  if (['how', 'settings'].includes(name)) back = screen;
  screen = name;
  $('menu').hidden = false;
  $$('[data-screen]').forEach((s) => { s.hidden = s.dataset.screen !== name; });
  $$('.poster')[0].scrollTop = 0;
  $$(`[data-screen="${name}"] .main, [data-screen="${name}"] .list button`)[0]?.focus({ focusVisible: false, preventScroll: true });
  if (name === 'join') $('code').focus();
}
$$('[data-go]').forEach((b) => { b.onclick = () => go(b.dataset.go); });
$$('[data-back]').forEach((b) => { b.onclick = () => go(back); });
const CHOICES = {
  mode: Object.entries(MODES).map(([k, m]) => [k, m.label, m.blurb]),
  difficulty: Object.entries(BOTS).map(([k, b]) => [k, b.name, b.label]),
};
$$('.choices').forEach((box, n) => {
  const key = box.dataset.name;
  for (const [v, title, blurb] of CHOICES[key]) {
    const l = el('label'), i = el('input');
    Object.assign(i, { type: 'radio', name: key + n, checked: conf[key] === v });
    i.onchange = () => { conf[key] = v; save(); $$('.choices input').forEach((o) => o.sync()); };
    i.sync = () => { i.checked = conf[key] === v; };
    l.append(i, el('b', title), el('small', blurb));
    box.append(l);
  }
});
$$('input[type=range]').forEach((i) => {
  const out = i.parentElement.querySelector('output'), put = () => { out.textContent = Math.round(conf[i.name] * 100) + ' %'; };
  i.value = conf[i.name];
  i.oninput = () => { conf[i.name] = +i.value; put(); save(); setVolume(conf.vol); };
  put();
});
$$('input[type=checkbox]').forEach((i) => { i.checked = conf[i.name]; i.onchange = () => { conf[i.name] = i.checked; save(); }; });
$('name').value = conf.name;
$('name').oninput = () => { conf.name = $('name').value; save(); };
const names = ['Rojo', 'Negro', 'Azul', 'Verde', 'Naranja', 'Morado', 'Rosa', 'Turquesa'];
COLORS.forEach((c, i) => {
  const b = el('button');
  b.style.background = hex(c);
  b.setAttribute('aria-label', names[i]);
  b.setAttribute('aria-pressed', c === conf.color);
  b.onclick = () => { conf.color = c; save(); $$('#colors button').forEach((o) => o.setAttribute('aria-pressed', o === b)); };
  $('colors').append(b);
});
document.fonts.ready.then(() => {
  for (const [k, L] of Object.entries(LAMPS)) {
    const li = el('li'), d = el('div', L.name);
    if (L.hint) d.append(el('small', L.hint));
    li.append(token(k), d);
    $('lamps').append(li);
  }
});

// ---------- Bucle ----------
let last = performance.now();
function simulate(dt) {
  if (!table || (paused && !link)) return;
  readInput();
  // Pasos cortos: una bola rápida no se salta el punto de golpeo
  for (let left = dt; left > 0; left -= 1 / 90) table.step(Math.min(left, 1 / 90), mode === 'play' ? input : null);
}
function hints(dt) {
  if (notice && (notice.t -= dt) > 0) return hud.hint(notice.text);
  const t = table, s = t.mySide, tap = ptr.touch ? 'Toca' : 'Haz clic';
  if (link?.away) return hud.hint(`Esperando a ${[...t.people.values()].filter((p) => !p.bot).sort((a, b) => a.id - b.id)[0]?.name}, que ha salido un momento`);
  if (s < 0) hud.hint(`Estás en la cola. ${t.queue.length ? '' : 'Entras cuando acabe esta partida'}`.trim());
  else if (t.state === 'serve' && t.server === s) hud.hint(`${tap} para sacar`);
  else if (t.state === 'serve') hud.hint(`Saca ${t.who(1 - s)?.name}`);
  else hud.hint('');
}
function draw(dt) {
  view.adapt(dt);
  view.render(table, paused && !link ? 0 : dt, { guide: conf.guide, menu: mode === 'menu' });
  if (mode === 'play') { hud.update(table, dt); hints(dt); }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (dt <= 0 || !table) return;
  simulate(dt);
  draw(dt);
}
// Con la pestaña oculta el navegador para el dibujo; un hilo mantiene viva la sala
try {
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
  w.onmessage = () => {
    if (!document.hidden || !link) return;
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.25);
    if (dt < 0.02) return;
    last = now;
    simulate(dt);
  };
} catch { /* sin hilos */ }
cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); hud.shout('Recuperando los gráficos', 'Si tarda, recarga la página', 30); });
cv.addEventListener('webglcontextrestored', () => hud.hush());

setVolume(conf.vol);
await document.fonts.load('40px Shrikhand').catch(() => {});
attract();
const room = cleanCode(new URLSearchParams(location.search).get('sala'));
if (room) { $('code').value = room; go('join'); } else go('home');
requestAnimationFrame(frame);

// Solo en local, para las pruebas
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.bote = { get table() { return table; }, get link() { return link; }, get mode() { return mode; }, view, input, ptr, conf, simulate, draw, PLANE, clamp };
