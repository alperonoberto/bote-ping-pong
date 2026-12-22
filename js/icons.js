// Dibujos de las bonificaciones: los mismos en los farolillos y en el marcador.
import { LAMPS } from './config.js';

export function drawIcon(g, type, s, ink) {
  const L = LAMPS[type];
  g.save();
  g.translate(s / 2, s / 2);
  g.strokeStyle = g.fillStyle = ink;
  g.lineWidth = s * 0.075;
  g.lineCap = g.lineJoin = 'round';
  const u = s / 100;
  const racket = (x, y, r) => {
    g.beginPath(); g.arc(x * u, y * u, r * u, 0, 7); g.fill();
    g.beginPath(); g.moveTo((x + r * 0.6) * u, (y + r * 0.6) * u); g.lineTo((x + r * 1.55) * u, (y + r * 1.55) * u); g.stroke();
  };
  if (L.text) {
    g.font = `${s * 0.5}px Shrikhand, serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(L.text, 0, s * 0.03);
  } else if (type === 'grande') racket(-8, -8, 24);
  else if (type === 'encoge') {
    racket(-3, -3, 9);
    for (const a of [0.78, 3.92]) { // flechas hacia dentro
      g.save(); g.rotate(a + Math.PI / 2 + 0.78);
      g.beginPath(); g.moveTo(-9 * u, -34 * u); g.lineTo(0, -23 * u); g.lineTo(9 * u, -34 * u); g.stroke();
      g.restore();
    }
  } else if (type === 'loca') {
    g.beginPath();
    for (let i = 0; i <= 30; i++) g.lineTo((-30 + i * 1.7) * u, Math.sin(i / 3) * 14 * u);
    g.stroke();
    g.beginPath(); g.arc(28 * u, -8 * u, 8 * u, 0, 7); g.fill();
  } else if (type === 'fantasma') {
    g.setLineDash([9 * u, 11 * u]);
    g.beginPath(); g.arc(0, 0, 23 * u, 0, 7); g.stroke();
  } else if (type === 'lenta') {
    g.beginPath(); g.arc(0, 0, 24 * u, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(0, -13 * u); g.lineTo(0, 0); g.lineTo(10 * u, 6 * u); g.stroke();
  } else if (type === 'muro') {
    g.beginPath(); g.arc(0, 0, 21 * u, 0, 7); g.lineWidth = 13 * u; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 13 * u; g.lineCap = 'butt';
    for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, 21 * u, i * 1.571, i * 1.571 + 0.5); g.stroke(); }
  }
  g.restore();
}
export function iconURL(type, ink = '#4d0c25', size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  drawIcon(c.getContext('2d'), type, size, ink);
  return c.toDataURL();
}
