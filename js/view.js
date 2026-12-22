// Escena: una caseta de feria vacía, la mesa, dos raquetas y la bola.
import * as T from '../vendor/three.module.min.js';
import { TABLE, BALL_R, RACKET_R, PLANE, LAMPS, DIANA_R, DUENDE, clamp, lerp } from './config.js';
import { posAt } from './ball.js';
import { flip } from './game.js';
import { drawIcon } from './icons.js';

const C = { wine: '#5a1030', wineDark: '#471026', albero: '#d9962f', navy: '#183a68', cream: '#fff1d2', mustard: '#f2b632' };
const V = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), K = new T.Color();
const HIDE = new T.Matrix4().makeScale(0, 0, 0);

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const lam = (o) => new T.MeshLambertMaterial(o);
const bas = (o) => new T.MeshBasicMaterial(o);

export class View {
  constructor(el) {
    this.r = new T.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    this.r.setClearColor(C.wineDark);
    this.scene = new T.Scene();
    this.scene.fog = new T.Fog(C.wineDark, 9, 17);
    this.cam = new T.PerspectiveCamera(42, 1, 0.05, 40);
    this.scene.add(new T.HemisphereLight(0xffe6c0, 0x7a3040, 2.1));
    const key = new T.DirectionalLight(0xfff0d0, 1.7);
    key.position.set(1.5, 5, 3);
    this.scene.add(key);
    this.side = 0; this.time = 0; this.shake = 0; this.scale = 1; this.slow = 0.016; this.lampObj = new Map(); this.colors = [];
    this.build();
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = innerWidth, h = innerHeight, a = w / h;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2) * this.scale);
    this.r.setSize(w, h, false);
    this.cam.aspect = a;
    this.tall = clamp((1.25 - a) / 0.75, 0, 1); // 1 en un móvil en vertical
    this.home = new T.Vector3(0, lerp(1.92, 2.75, this.tall), lerp(3.42, 3.95, this.tall));
    this.look = new T.Vector3(0, lerp(0.86, 0.9, this.tall), lerp(-0.2, 0.15, this.tall));
    // siempre cabe la mesa entera a lo ancho, con margen para la raqueta
    const need = 2 * Math.atan(Math.tan(Math.atan(lerp(1.12, 0.98, this.tall) / (this.home.z - PLANE))) / a) * 57.3;
    this.fov = Math.max(42, Math.min(need, 80));
    this.cam.fov = this.fov;
    this.cam.updateProjectionMatrix();
  }
  adapt(dt) {
    this.slow = lerp(this.slow, dt, 0.03);
    this.adT = (this.adT || 0) + dt;
    if (this.adT < 2) return;
    this.adT = 0;
    if (this.slow > 1 / 48 && this.scale > 0.55) { this.scale -= 0.12; this.resize(); }
  }

  build() {
    const add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); this.scene.add(m); return m; };
    // Suelo de albero
    const floor = canvas(512, 512, (g, s) => {
      g.fillStyle = C.albero; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '90,45,10' : '255,225,150'},${Math.random() * 0.13})`; g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 3, 2); }
    });
    floor.wrapS = floor.wrapT = T.RepeatWrapping; floor.repeat.set(5, 5);
    add(new T.PlaneGeometry(26, 26).rotateX(-Math.PI / 2), lam({ map: floor }));

    // Lona a rayas en tres lados y su volante
    const stripes = canvas(256, 64, (g, w, h) => { g.fillStyle = C.wine; g.fillRect(0, 0, w, h); g.fillStyle = '#74173c'; g.fillRect(0, 0, w / 2, h); });
    stripes.wrapS = T.RepeatWrapping;
    const wall = (w, x, z, ry) => {
      const t = stripes.clone(); t.repeat.set(w / 1.5, 1); t.needsUpdate = true;
      const m = add(new T.PlaneGeometry(w, 5), lam({ map: t }), x, 2.5, z);
      m.rotation.y = ry;
      const n = Math.round(w / 0.75);
      for (let i = 0; i < n; i++) { // volante festoneado
        const f = new T.Mesh(new T.CircleGeometry(0.375, 16, Math.PI, Math.PI), lam({ color: i % 2 ? C.cream : '#c8283c' }));
        f.position.set(-w / 2 + 0.375 + i * 0.75, -0.02, 0.06);
        m.add(f);
      }
      const band = new T.Mesh(new T.PlaneGeometry(w, 0.34), lam({ color: C.mustard }));
      band.position.set(0, 0.15, 0.05);
      m.add(band);
    };
    wall(15, 0, -6.6, 0); wall(15, -7.2, 0, Math.PI / 2); wall(15, 7.2, 0, -Math.PI / 2);

    // Guirnaldas de bombillas y farolillos de adorno
    const bulbs = [];
    const garland = (a, b, sag, n) => {
      const pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return new T.Vector3().lerpVectors(a, b, t).add(V.set(0, -sag * 4 * t * (1 - t), 0)); });
      this.scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x2a0815 })));
      bulbs.push(...pts.slice(1, -1));
      return pts;
    };
    const v = (x, y, z) => new T.Vector3(x, y, z);
    garland(v(-7, 2.75, -5.4), v(7, 2.75, -5.4), 0.32, 26);
    garland(v(-7, 3.1, -3.4), v(7, 3.1, -3.4), 0.5, 26);
    const bi = new T.InstancedMesh(new T.SphereGeometry(0.055, 8, 6), bas({ color: 0xffe9a8, fog: false }), bulbs.length);
    bulbs.forEach((p, i) => bi.setMatrixAt(i, M.makeTranslation(p.x, p.y - 0.07, p.z)));
    this.scene.add(bi);
    const deco = [0xe2352f, 0xffc928, 0x2fae66, 0x3f7fd8, 0xe85aa0, 0xff7a1a];
    this.deco = [];
    for (let i = 0; i < 13; i++) {
      const l = this.lantern(deco[i % 6], 0.3);
      l.position.set(-5.4 + i * 0.9, 2.02 - Math.sin((i / 12) * Math.PI) * 0.12, -5.2);
      this.scene.add(l); this.deco.push(l);
    }

    // Mesa
    const top = canvas(1024, 1840, (g, w, h) => {
      g.fillStyle = C.navy; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.025)'; for (let i = 0; i < 500; i++) g.fillRect(Math.random() * w, Math.random() * h, 60, 2);
      g.fillStyle = C.cream; const e = 14;
      g.fillRect(0, 0, w, e); g.fillRect(0, h - e, w, e); g.fillRect(0, 0, e, h); g.fillRect(w - e, 0, e, h); g.fillRect(w / 2 - 2, 0, 4, h);
    });
    const slab = new T.Mesh(new T.BoxGeometry(TABLE.w, 0.045, TABLE.l), [lam({ color: '#0f2747' }), lam({ color: '#0f2747' }), lam({ map: top }), lam({ color: '#0f2747' }), lam({ color: '#0f2747' }), lam({ color: '#0f2747' })]);
    slab.position.y = TABLE.h - 0.0225;
    this.scene.add(slab);
    for (const x of [-0.6, 0.6]) for (const z of [-1.05, 1.05]) add(new T.BoxGeometry(0.06, TABLE.h, 0.06), lam({ color: '#2a0f1b' }), x, TABLE.h / 2 - 0.03, z);
    const blob = canvas(256, 256, (g, s) => { const q = g.createRadialGradient(s / 2, s / 2, 10, s / 2, s / 2, s / 2); q.addColorStop(0, 'rgba(50,15,5,.62)'); q.addColorStop(0.6, 'rgba(50,15,5,.4)'); q.addColorStop(1, 'rgba(50,15,5,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); });
    add(new T.PlaneGeometry(2.7, 4.2).rotateX(-Math.PI / 2), bas({ map: blob, transparent: true, depthWrite: false }), 0, 0.01, 0);
    const mesh = canvas(512, 64, (g, w, h) => { g.strokeStyle = 'rgba(255,241,210,.6)'; g.lineWidth = 1.4; for (let i = 0; i <= w; i += 9) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); } for (let i = 0; i <= h; i += 9) { g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } });
    add(new T.PlaneGeometry(TABLE.w + 0.3, TABLE.net), bas({ map: mesh, transparent: true, side: T.DoubleSide }), 0, TABLE.h + TABLE.net / 2, 0);
    add(new T.BoxGeometry(TABLE.w + 0.3, 0.016, 0.012), lam({ color: C.cream, emissive: 0x554430 }), 0, TABLE.h + TABLE.net, 0);
    for (const x of [-1, 1]) add(new T.BoxGeometry(0.03, 0.2, 0.05), lam({ color: '#2a0f1b' }), x * (TABLE.w / 2 + 0.15), TABLE.h + 0.07, 0);

    // Bola, sombra, estela y guía
    this.ball = add(new T.SphereGeometry(BALL_R, 20, 14), lam({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.55 }));
    this.halo = add(new T.SphereGeometry(BALL_R * 2.3, 16, 12), bas({ color: 0xffc928, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    this.shadow = add(new T.CircleGeometry(1, 20).rotateX(-Math.PI / 2), bas({ color: 0x050a18, transparent: true, opacity: 0.5, depthWrite: false }));
    this.trail = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), bas({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }), 16);
    this.trail.frustumCulled = false; this.scene.add(this.trail); this.crumbs = [];
    this.ring = add(new T.TorusGeometry(1, 0.045, 8, 44), bas({ color: 0xfff1d2, transparent: true, depthTest: false }));
    this.dot = add(new T.TorusGeometry(BALL_R * 1.8, 0.007, 6, 28), bas({ color: 0xfff1d2, transparent: true, opacity: 0.8, depthTest: false }));
    this.ring.renderOrder = this.dot.renderOrder = 5;
    this.marks = Array.from({ length: 5 }, () => { const m = add(new T.RingGeometry(0.75, 1, 28).rotateX(-Math.PI / 2), bas({ color: 0xfff1d2, transparent: true, depthWrite: false })); m.visible = false; return m; });

    // Diana
    const bull = canvas(256, 256, (g, s) => [[0.5, '#c8283c'], [0.38, C.cream], [0.26, '#c8283c'], [0.13, C.mustard]].forEach(([r, c]) => { g.fillStyle = c; g.beginPath(); g.arc(s / 2, s / 2, s * r, 0, 7); g.fill(); }));
    this.diana = add(new T.PlaneGeometry(DIANA_R * 2, DIANA_R * 2).rotateX(-Math.PI / 2), bas({ map: bull, transparent: true, opacity: 0.92, depthWrite: false }), 0, TABLE.h + 0.003, 0);

    this.rackets = [this.racket(), this.racket()];
    this.rackets.forEach((r) => this.scene.add(r.g));

    // Confeti
    this.bits = Array.from({ length: 220 }, () => ({ life: 0 }));
    this.conf = new T.InstancedMesh(new T.PlaneGeometry(0.035, 0.05), bas({ side: T.DoubleSide }), this.bits.length);
    this.conf.frustumCulled = false;
    this.bits.forEach((_, i) => { this.conf.setMatrixAt(i, HIDE); this.conf.setColorAt(i, K.set(0xffffff)); });
    this.scene.add(this.conf); this.nb = 0;
  }

  lantern(color, size, type) {
    const g = new T.Group(), body = new T.Group();
    g.add(body);
    const m = lam({ color, emissive: color, emissiveIntensity: 0.55 });
    const prof = [];
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI; prof.push(new T.Vector2(0.1 + Math.sin(a) * 0.38 + (i % 2 ? 0.018 : -0.012), -Math.cos(a) * 0.42)); }
    const b = new T.Mesh(new T.LatheGeometry(prof, 20), m);
    body.add(b);
    for (const y of [-0.43, 0.43]) { const c = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 0.05, 14), lam({ color: 0x2a0815 })); c.position.y = y; body.add(c); }
    const s = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, type ? 9 : 2.4, 4), bas({ color: 0x2a0815 }));
    s.position.y = 0.45 + (type ? 4.5 : 1.2); g.add(s);
    if (type) {
      const t = canvas(128, 128, (c, w) => { c.fillStyle = '#fff8e6'; c.beginPath(); c.arc(w / 2, w / 2, w * 0.47, 0, 7); c.fill(); drawIcon(c, type, w, '#4d0c25'); });
      const i = new T.Sprite(new T.SpriteMaterial({ map: t }));
      i.scale.setScalar(0.72); i.position.z = 0.66; i.renderOrder = 3;
      body.add(i);
    }
    g.scale.setScalar(size);
    g.userData = { body, size, born: this.time };
    return g;
  }

  racket() {
    const g = new T.Group(), k = new T.Group();
    g.add(k);
    const mats = { rubber: lam({ color: 0xd8202f }), edge: lam({ color: 0xc98d4b }), back: lam({ color: 0x1a1a22 }) };
    const disc = (r, d, z, m) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, d, 40).rotateX(Math.PI / 2), m); o.scale.y = 1.06; o.position.z = z; k.add(o); };
    disc(RACKET_R, 0.014, 0, mats.edge);
    disc(RACKET_R * 0.965, 0.008, 0.01, mats.rubber);
    disc(RACKET_R * 0.965, 0.008, -0.01, mats.back);
    const neck = new T.Mesh(new T.CylinderGeometry(0.03, 0.055, 0.07, 4, 1).rotateY(Math.PI / 4), mats.edge);
    neck.scale.z = 0.35; neck.position.y = -RACKET_R * 1.12; k.add(neck);
    const grip = new T.Mesh(new T.BoxGeometry(0.044, 0.17, 0.032), lam({ color: 0xe0ac68 }));
    grip.position.y = -RACKET_R * 1.12 - 0.11; k.add(grip);
    for (let i = 0; i < 3; i++) { const b = new T.Mesh(new T.BoxGeometry(0.046, 0.012, 0.034), lam({ color: 0x5a1030 })); b.position.y = grip.position.y - 0.05 + i * 0.05; k.add(b); }
    const glow = new T.Mesh(new T.TorusGeometry(RACKET_R * 1.06, 0.012, 8, 44), bas({ color: 0xffc928, transparent: true, opacity: 0 }));
    glow.scale.y = 1.06; k.add(glow);
    return { g, k, mats, glow, swing: 0, x: 0, y: 1, z: PLANE };
  }

  // ---------- Sucesos ----------
  match(t) {
    this.side = t.mySide === 1 ? 1 : 0;
    [0, 1].forEach((s) => { const p = t.who(s); if (p) this.rackets[s].mats.rubber.color.set(p.color), this.rackets[s].mats.back.color.set(p.color).multiplyScalar(0.8); });
    this.crumbs = [];
  }
  toView(side, p) { return side === this.side ? p : flip(p); }
  hit(ev) { const r = this.rackets[ev.side]; r.swing = ev.q || ev.d ? 1.5 : 1; if (ev.d) this.shake = 0.7; else if (ev.q === 2) this.shake = Math.max(this.shake, 0.3); this.crumbs = []; }
  bounce(p, kind) {
    if (kind !== 1) return;
    const q = this.toView(0, p), m = this.marks.find((o) => !o.visible) || this.marks[0];
    m.visible = true; m.userData.t = 0; m.position.set(q.x, TABLE.h + 0.006, q.z);
  }
  confetti(x, y, z, n, colors, power = 1) {
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.nb], a = Math.random() * 6.283, s = (0.6 + Math.random() * 1.8) * power;
      Object.assign(b, { life: 1.1 + Math.random(), x, y, z, vx: Math.cos(a) * s, vy: 1 + Math.random() * 2.4 * power, vz: Math.sin(a) * s, r: Math.random() * 6, w: (Math.random() - 0.5) * 14 });
      this.conf.setColorAt(this.nb, K.set(colors[(Math.random() * colors.length) | 0]));
      this.nb = (this.nb + 1) % this.bits.length;
    }
    this.conf.instanceColor.needsUpdate = true;
  }

  // Convierte un punto de la pantalla en una posición de la raqueta
  aim(px, py, z) {
    V.set((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position);
    const t = (z - this.cam.position.z) / V.z;
    return { x: this.cam.position.x + V.x * t, y: this.cam.position.y + V.y * t };
  }

  render(t, dt, { guide = true, menu = false } = {}) {
    this.time += dt;
    const time = this.time, spec = t.mySide < 0;
    // Cámara
    this.shake *= Math.exp(-7 * dt);
    if (menu) {
      const a = Math.sin(time * 0.12) * 0.5 + 0.75;
      this.cam.position.set(Math.sin(a) * 3.6, 1.95, Math.cos(a) * 3.6);
      V.set(0, 0.85, 0);
      this.cam.fov = this.tall > 0.5 ? 62 : 44;
      this.cam.updateProjectionMatrix();
      this.cam.lookAt(V);
    } else {
      this.cam.position.copy(this.home);
      if (spec) this.cam.position.set(2.9, 2.15, 2.6);
      if (this.cam.fov !== this.fov) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
      this.cam.lookAt(spec ? V.set(0, 0.85, 0) : this.look);
      this.cam.position.x += Math.sin(time * 71) * this.shake * 0.02; this.cam.position.y += Math.sin(time * 83) * this.shake * 0.02;
    }

    // Raquetas
    for (let s = 0; s < 2; s++) {
      const R = t.rackets[s], o = this.rackets[s], p = this.toView(s, R), m = s === this.side ? 1 : -1;
      o.swing *= Math.exp(-9 * dt);
      o.g.position.set(p.x, p.y, p.z - m * o.swing * 0.13);
      o.g.rotation.y = m === 1 ? 0 : Math.PI;
      const tx = clamp(R.vx * 0.09, -0.5, 0.5);
      o.k.rotation.z = lerp(o.k.rotation.z, clamp(-R.x * 0.55, -0.9, 0.9) - tx, 1 - Math.exp(-14 * dt));
      o.k.rotation.y = lerp(o.k.rotation.y, -tx * 0.8, 1 - Math.exp(-14 * dt));
      o.k.rotation.x = -o.swing * 0.35 + clamp(R.vy * 0.06, -0.3, 0.3);
      o.g.scale.setScalar(R.size);
      o.g.visible = !!t.who(s);
      const full = t.duende[s] >= DUENDE;
      o.glow.material.opacity = lerp(o.glow.material.opacity, full ? 0.75 + Math.sin(time * 9) * 0.25 : (t.duende[s] / DUENDE) * 0.35, 1 - Math.exp(-8 * dt));
      o.glow.material.color.set(full ? 0xff5a1f : 0xffc928);
      // La propia deja ver la bola a través
      const own = !menu && s === t.mySide;
      for (const mt of Object.values(o.mats)) { if (mt.transparent !== own) { mt.transparent = own; mt.needsUpdate = true; } mt.opacity = own ? 0.86 : 1; }
    }

    // Bola
    let b = null, ghost = 1;
    if (t.path && t.state !== 'serve') {
      const p = posAt(t.path, t.pt);
      b = this.toView(t.by, p);
      if (t.pt > t.path.end + 0.35) b = null;
      if (t.path.gh) { const f = clamp(t.pt / (t.path.plan?.t || t.path.end), 0, 1); ghost = f > 0.22 && f < 0.72 ? 0.05 : 1; }
    } else if (t.state === 'serve' && t.who(t.server)) {
      const R = t.rackets[t.server], p = this.toView(t.server, { x: R.x, y: R.y, z: R.z - 0.06 });
      b = { x: p.x, y: p.y + 0.02 + Math.abs(Math.sin(time * 5)) * 0.05, z: p.z };
    }
    const mat = this.ball.material;
    this.ball.visible = !!b;
    mat.transparent = ghost < 1; mat.opacity = ghost;
    const heat = t.rules.extras ? clamp((t.bote() - 1) / 9, 0, 1) : 0;
    this.halo.visible = !!b && heat > 0.05 && ghost === 1;
    this.shadow.visible = !!b && ghost === 1;
    if (b) {
      this.ball.position.set(b.x, b.y, b.z);
      this.halo.position.copy(this.ball.position);
      this.halo.material.opacity = heat * (0.34 + Math.sin(time * 16) * 0.06);
      this.halo.material.color.set(heat > 0.6 ? 0xff5a1f : 0xffc928);
      const over = Math.abs(b.x) < TABLE.w / 2 && Math.abs(b.z) < TABLE.l / 2 && b.y > TABLE.h;
      const h = b.y - (over ? TABLE.h : 0);
      this.shadow.position.set(b.x, over ? TABLE.h + 0.004 : 0.02, b.z);
      this.shadow.scale.setScalar(BALL_R * (1.1 + h * 0.7));
      this.shadow.material.opacity = clamp(0.62 - h * 0.35, 0.12, 0.6);
      if (ghost === 1 && t.state !== 'serve') this.crumbs.unshift([b.x, b.y, b.z]);
    }
    if (this.crumbs.length > 48) this.crumbs.length = 48;
    if (!b || ghost < 1) this.crumbs.splice(-3);
    this.trail.material.color.set(heat > 0.6 ? 0xff7a2f : heat > 0.2 ? 0xffc928 : 0xfff1d2);
    for (let i = 0; i < 16; i++) {
      const c = this.crumbs[Math.round((i + 1) * clamp(0.016 / Math.max(dt, 0.004), 0.5, 3))];
      if (!c) { this.trail.setMatrixAt(i, HIDE); continue; }
      const s = BALL_R * (0.85 - i * 0.048);
      this.trail.setMatrixAt(i, M.compose(V.set(...c), Q.identity(), S.set(s, s, s)));
    }
    this.trail.instanceMatrix.needsUpdate = true;

    // Guía: el aro se cierra sobre el punto de golpeo justo cuando hay que hacer clic
    const plan = !menu && guide && t.state === 'play' && t.mySide >= 0 ? t.planFor(t.mySide) : null;
    const left = plan ? plan.t - t.pt : -1;
    this.ring.visible = this.dot.visible = !!plan && left > -0.05 && left < 0.95;
    if (this.ring.visible) {
      this.ring.position.set(plan.x, plan.y, plan.z); this.dot.position.copy(this.ring.position);
      const hot = left < 0.13;
      this.ring.scale.setScalar(BALL_R * 1.8 + Math.max(0, left) * 0.42);
      this.ring.material.color.set(hot ? 0xffc928 : 0xfff1d2);
      this.ring.material.opacity = clamp(1.15 - left, 0.15, hot ? 1 : 0.7);
    }

    for (const m of this.marks) {
      if (!m.visible) continue;
      m.userData.t += dt;
      const k = m.userData.t / 0.45;
      if (k > 1) { m.visible = false; continue; }
      m.scale.setScalar(0.03 + k * 0.11); m.material.opacity = 0.8 * (1 - k);
    }
    this.diana.visible = !!t.diana && !menu;
    if (t.diana) { const p = this.toView(t.diana.side, t.diana); this.diana.position.set(p.x, TABLE.h + 0.003, p.z); this.diana.scale.setScalar(1 + Math.sin(time * 4) * 0.04); }

    // Farolillos
    for (const [id, o] of this.lampObj) if (!t.lamps.some((l) => l.id === id)) { this.scene.remove(o); this.lampObj.delete(id); }
    for (const l of t.lamps) {
      let o = this.lampObj.get(l.id);
      if (!o) { o = this.lantern(LAMPS[l.type].color, 0.36, l.type); this.scene.add(o); this.lampObj.set(l.id, o); }
      const k = 1 - Math.exp(-(time - o.userData.born) * 5);
      o.position.set(this.side === 0 ? l.x : -l.x, lerp(3, l.y, k), 0);
      o.rotation.z = Math.sin(time * 1.7 + l.x * 9) * 0.05;
      const cx = this.cam.position.x - o.position.x, cz = this.cam.position.z;
      o.userData.body.rotation.y = Math.atan2(cx, cz);
    }
    this.deco.forEach((l, i) => { l.rotation.z = Math.sin(time * 1.1 + i) * 0.05; });

    this.bits.forEach((p, i) => {
      if (p.life <= 0) return;
      p.life -= dt;
      if (p.life <= 0) { this.conf.setMatrixAt(i, HIDE); return; }
      p.vy -= 4.2 * dt; p.vx *= 1 - 1.4 * dt; p.vz *= 1 - 1.4 * dt;
      p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt; p.r += p.w * dt;
      Q.setFromAxisAngle(V.set(0.6, 0.6, 0.52), p.r);
      const s = Math.min(1, p.life * 2);
      this.conf.setMatrixAt(i, M.compose(V.set(p.x, p.y, p.z), Q, S.set(s, s, s)));
    });
    this.conf.instanceMatrix.needsUpdate = true;
    this.r.render(this.scene, this.cam);
  }
}
