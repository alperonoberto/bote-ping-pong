// Trayectorias de la bola. Una jugada es una lista de tramos parabólicos que calcula quien golpea
// y que todos los equipos reproducen igual, así nadie ve una bola distinta.
// Coordenadas locales de quien golpea: x a su derecha, y hacia arriba, z hacia sí mismo.
import { TABLE, BALL_R, PLANE, clamp } from './config.js';

const G = 9.81;
const TOP = TABLE.h + BALL_R;
const HW = TABLE.w / 2 + BALL_R * 0.6, HL = TABLE.l / 2 + BALL_R * 0.6;
const r3 = (v) => Math.round(v * 1000) / 1000;

const at = (s, t) => ({ x: s.x + s.vx * t + (s.ax * t * t) / 2, y: s.y + s.vy * t - (s.g * t * t) / 2, z: s.z + s.vz * t });
// Instante en que el tramo baja hasta la altura h
const fall = (s, h) => {
  const d = s.vy * s.vy + 2 * s.g * (s.y - h);
  return d < 0 ? Infinity : (s.vy + Math.sqrt(d)) / s.g;
};

// shot: {tx, depth, T, top, side, loca, ghost}. Efectos entre -1 y 1.
export function makePath(from, shot, serve = false) {
  const top = clamp(shot.top || 0, -1, 1), side = clamp(shot.side || 0, -1, 1);
  const segs = [];
  let s;
  if (serve) {
    // Saque: primero bota en el campo propio
    const T = 0.27, z1 = 0.78, x1 = from.x * 0.8;
    segs.push({ x: from.x, y: from.y, z: from.z, vx: (x1 - from.x) / T, vy: (TOP - from.y + (G * T * T) / 2) / T, vz: (z1 - from.z) / T, ax: 0, g: G, T, b: 1 });
    from = { x: x1, y: TOP, z: z1 };
  }
  let T = shot.T;
  const g = G * (1 + 0.28 * top), ax = side * 2.6;
  for (let i = 0; i < 24; i++) {
    s = { x: from.x, y: from.y, z: from.z, vx: (shot.tx - from.x) / T - (ax * T) / 2, vy: (TOP - from.y + (g * T * T) / 2) / T, vz: (-shot.depth - from.z) / T, ax, g };
    const tn = from.z / -s.vz;
    if (shot.low || at(s, tn).y > TABLE.h + TABLE.net + BALL_R + 0.03) break;
    T *= 1.05; // no libra la red: golpe más bombeado
  }
  let res = 'in', bounce = -1, plan = null;
  for (let n = 0; n < 4; n++) {
    const tn = s.z > 0 && s.vz < 0 ? s.z / -s.vz : Infinity;
    const tt = fall(s, TOP);
    const p = at(s, tt);
    const overTable = Number.isFinite(tt) && Math.abs(p.x) <= HW && Math.abs(p.z) <= HL;
    if (tn < tt + 0.001 && at(s, tn).y < TABLE.h + TABLE.net + BALL_R * 0.5 && Math.abs(at(s, tn).x) < HW + 0.12) {
      // A la red: cae muerta en el campo propio
      s.T = tn; s.b = 2; segs.push(s);
      const q = at(s, tn);
      const drop = { ...q, z: 0.05, vx: s.vx * 0.1, vy: 0, vz: 0.35, ax: 0, g: G };
      drop.T = fall(drop, TOP); drop.b = 1; segs.push(drop);
      res = 'net';
      break;
    }
    if (overTable && p.z < 0) {
      s.T = tt; s.b = 1; segs.push(s);
      if (bounce >= 0) break; // segundo bote: se acabó
      bounce = segs.length - 1;
      s = { x: p.x, y: TOP, z: p.z, vx: (s.vx + s.ax * tt) * 0.9 + side * 0.35, vy: Math.abs(s.vy - s.g * tt) * (0.84 - 0.09 * top), vz: s.vz * (0.92 + 0.17 * top), ax: ax * 0.6, g: G };
      continue;
    }
    if (overTable) { s.T = tt; s.b = 1; segs.push(s); res = 'net'; break; } // bota en su propio campo
    // Fuera de la mesa: sigue hasta el suelo
    s.T = Math.min(fall(s, BALL_R), 1.6); s.b = 3; segs.push(s);
    if (bounce < 0) res = 'out';
    break;
  }
  for (const q of segs) for (const k in q) q[k] = r3(q[k]);
  const path = { segs, res, bounce, w: shot.loca ? 0.13 : 0, gh: shot.ghost ? 1 : 0 };
  path.end = r3(segs.reduce((t, q) => t + q.T, 0));
  // Dónde puede golpear el rival: en su plano o, si la bola se queda corta, antes del segundo bote
  if (res === 'in') {
    const t0 = segs.slice(0, bounce + 1).reduce((t, q) => t + q.T, 0), q = segs[bounce + 1];
    let t = (PLANE + q.z) / -q.vz;
    if (t > q.T * 0.8) t = q.T * 0.62;
    plan = { t: r3(t0 + t) };
    const e = posAt(path, plan.t);
    plan.x = r3(e.x); plan.y = r3(e.y); plan.z = r3(e.z);
  }
  path.plan = plan;
  return path;
}

export function posAt(path, t) {
  let i = 0;
  let u = Math.max(0, t);
  while (i < path.segs.length - 1 && u > path.segs[i].T) u -= path.segs[i++].T;
  const s = path.segs[i];
  const p = at(s, Math.min(u, s.T + 0.4));
  if (path.w && i >= path.bounce - (path.segs.length > 3 ? 1 : 0)) p.x += path.w * Math.sin(t * 15) * Math.min(1, t * 3);
  p.seg = i;
  return p;
}

// Punto por el que cruza la red
export function netCross(path) {
  let t0 = 0;
  for (const s of path.segs) {
    if (s.z > 0 && s.vz < 0) {
      const t = s.z / -s.vz;
      if (t <= s.T) { const p = posAt(path, t0 + t); return { t: t0 + t, x: p.x, y: p.y }; }
    }
    t0 += s.T;
  }
  return null;
}
export function landing(path) {
  if (path.res !== 'in') return null;
  let t = 0;
  for (let i = 0; i <= path.bounce; i++) t += path.segs[i].T;
  const s = path.segs[path.bounce + 1];
  return { t, x: s.x, z: s.z };
}
