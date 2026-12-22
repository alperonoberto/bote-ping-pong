// Salas entre navegadores (WebRTC con PeerJS). Quien abre la sala hace de anfitrión y reenvía los mensajes.
import { VERSION } from './config.js';

const PREFIX = 'bote-pingpong-v' + VERSION + '-';
const PUBLIC_ROOMS = 8;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => ABC[b % ABC.length]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export const isPublic = (code) => /^PUB\d$/.test(code);
const fail = (code) => Object.assign(new Error(code), { code });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Pruebas en local: ?signal=9000 usa un servidor PeerJS propio en ese puerto
function peerOptions() {
  const port = new URLSearchParams(location.search).get('signal');
  if (port && ['localhost', '127.0.0.1'].includes(location.hostname)) return { host: location.hostname, port: +port, path: '/', secure: false, config: { iceServers: [] } };
  return {};
}

let lib;
function loadLib() {
  lib ??= window.Peer ? Promise.resolve() : new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/peerjs.min.js', import.meta.url).href;
    s.onload = ok;
    s.onerror = () => { lib = null; no(fail('signal')); };
    document.head.append(s);
  });
  return lib;
}

async function openPeer(id) {
  await loadLib();
  return new Promise((ok, no) => {
    const peer = id ? new window.Peer(id, peerOptions()) : new window.Peer(peerOptions());
    const timer = setTimeout(() => { peer.destroy(); no(fail('signal')); }, 12000);
    peer.once('open', () => { clearTimeout(timer); ok(peer); });
    peer.once('error', (e) => { clearTimeout(timer); peer.destroy(); no(fail(e.type === 'unavailable-id' ? 'taken' : e.type === 'browser-incompatible' ? 'browser' : 'signal')); });
  });
}

// Canal sin reenvíos para las raquetas; si no abre, se usa el normal
function fastChannel(conn, onMsg) {
  let ch = null;
  try {
    ch = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 100, ordered: false, maxRetransmits: 0 });
    ch.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } onMsg(m); };
  } catch { /* se queda el canal normal */ }
  return (msg) => {
    if (ch && ch.readyState === 'open') { if (ch.bufferedAmount < 60000) ch.send(JSON.stringify(msg)); } else if (conn.open) conn.send(msg);
  };
}

// handlers: {join(hello) -> {id, welcome} | {refuse}, message(id, m), leave(id)}
export class HostLink {
  static async open(code) {
    const l = new HostLink();
    l.code = code;
    l.host = true;
    l.clients = new Map();
    l.peer = await openPeer(PREFIX + code);
    l.peer.on('connection', (c) => l.accept(c));
    l.peer.on('disconnected', () => { if (!l.closed) setTimeout(() => { if (!l.closed && !l.peer.destroyed) l.peer.reconnect(); }, 3000); });
    l.peer.on('error', () => {});
    l.beat = setInterval(() => l.heartbeat(), 1500);
    return l;
  }
  accept(conn) {
    let id = 0;
    const bye = () => { if (!id) return; const gone = id; id = 0; this.clients.delete(gone); this.on?.leave(gone); };
    const receive = (m) => {
      const c = this.clients.get(id);
      if (!m || !c) return;
      c.seen = performance.now();
      if (m.e === 'pong') { const p = performance.now() - m.t; c.ping = c.ping ? c.ping * 0.7 + p * 0.3 : p; } else this.on?.message(id, m);
    };
    conn.on('data', (m) => {
      if (id) return receive(m);
      if (!m || m.e !== 'hello' || !this.on) return;
      const r = m.v !== VERSION ? { refuse: 'version' } : this.on.join(m);
      if (r.refuse) { conn.send({ e: 'no', why: r.refuse }); setTimeout(() => conn.close(), 800); return; }
      id = r.id;
      conn.send({ e: 'welcome', id, w: r.welcome });
      this.clients.set(id, { conn, seen: performance.now(), ping: 0, fast: fastChannel(conn, receive) });
      r.after?.();
    });
    conn.on('close', bye);
    conn.on('error', bye);
  }
  heartbeat() {
    const now = performance.now();
    for (const [id, c] of this.clients) {
      if (now - c.seen > 10000) { this.clients.delete(id); this.on?.leave(id); c.conn.close(); } else if (c.conn.open) c.conn.send({ e: 'ping', t: now });
    }
    if (this.clients.size) {
      const l = [...this.clients].map(([id, c]) => [id, Math.round(c.ping)]);
      this.broadcast({ e: 'pings', l });
      this.on?.pings(l);
    }
  }
  broadcast(m, except) { for (const [id, c] of this.clients) if (id !== except && c.conn.open) c.conn.send(m); }
  fast(m) { for (const c of this.clients.values()) c.fast(m); }
  close() { this.closed = true; this.on = null; clearInterval(this.beat); this.peer.destroy(); }
}

export class ClientLink {
  static async open(code, hello) {
    const l = new ClientLink();
    l.code = code;
    l.peer = await openPeer();
    try { await l.dial(hello); } catch (e) { l.close(); throw e; }
    return l;
  }
  dial(hello) {
    return new Promise((ok, no) => {
      const conn = (this.conn = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' }));
      this.early = [];
      let ready = false;
      const timer = setTimeout(() => no(fail('timeout')), 12000);
      const lost = () => {
        clearTimeout(timer);
        if (!ready) return no(fail('timeout'));
        if (!this.closed && !this.gone) { this.gone = true; this.onLost?.(); }
      };
      this.peer.on('error', (e) => { if (!ready) { clearTimeout(timer); no(fail(e.type === 'peer-unavailable' ? 'empty' : 'timeout')); } });
      const receive = (m) => {
        this.seen = performance.now();
        if (m.e === 'ping') conn.send({ e: 'pong', t: m.t });
        else if (this.table) this.table.fromHost(m);
        else if (m.e !== 'rr') this.early.push(m);
      };
      conn.on('open', () => { this.fast = fastChannel(conn, (m) => ready && receive(m)); conn.send({ e: 'hello', v: VERSION, ...hello }); });
      conn.on('data', (m) => {
        if (!m) return;
        if (ready) return receive(m);
        if (m.e === 'no') { clearTimeout(timer); no(fail(m.why)); }
        if (m.e === 'welcome') {
          clearTimeout(timer);
          ready = true;
          this.welcome = m;
          this.seen = performance.now();
          this.beat = setInterval(() => { if (performance.now() - this.seen > 7000) lost(); }, 1000);
          ok();
        }
      });
      conn.on('close', lost);
      conn.on('error', lost);
    });
  }
  attach(table) { this.table = table; for (const m of this.early.splice(0)) table.fromHost(m); }
  send(m) { if (this.conn.open) this.conn.send(m); }
  close() { this.closed = true; clearInterval(this.beat); this.peer.destroy(); }
}

// Abre la sala si está libre; si no, entra en ella
export async function joinOrHost(code, hello, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try { return await HostLink.open(code); } catch (e) { if (e.code !== 'taken') throw e; }
    try { return await ClientLink.open(code, hello); } catch (e) { if (e.code !== 'empty') throw e; }
    await wait(300 + Math.random() * 600);
  }
  throw fail('timeout');
}
export async function quickMatch(hello) {
  let last;
  for (let i = 1; i <= PUBLIC_ROOMS; i++) {
    try { return await joinOrHost('PUB' + i, hello, 1); } catch (e) {
      last = e;
      if (!['full', 'timeout', 'version'].includes(e.code)) throw e;
    }
  }
  throw last;
}
