import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const out = (...a) => console.log('##', ...a);
{ const p = await b.newPage(); p.on('console', (m) => m.type() === 'error' && out('consola', m.text().slice(0, 160)));
  await p.goto('http://localhost:8070/conexion.html'); await p.waitForFunction(() => document.getElementById('end').textContent, null, { timeout: 60000 }).catch(() => {});
  for (const l of (await p.innerText('#r')).split('\n').filter(Boolean).reduce((a, x, i) => (i % 2 ? a[a.length - 1] += ': ' + x : a.push(x), a), [])) out(l); out(await p.innerText('#end')); await p.close(); }
const LITE = 'window.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),16);';
const patch = (cfg) => `const R=RTCPeerConnection;window.RTCPeerConnection=function(c,...a){return new R({...c,...${cfg}},...a)};window.RTCPeerConnection.prototype=R.prototype;`;
const PILOT = () => { window.__log = []; setInterval(() => { const t = bote.table; if (!t || bote.mode !== 'play') return; if (t.fx.point && !t.__w) { t.__w = 1; const p = t.fx.point; t.fx.point = (e, x) => { __log.push([t.n, e.side, e.amount, e.k, e.score.join('-')].join(' ')); p(e, x); }; }
  const s = t.mySide; if (s < 0) return; if (t.state === 'serve' && t.server === s && t.time - t.serveAt > 0.5) bote.input.press = true; const pl = t.planFor(s); if (pl) { const v = bote.view; v.cam.updateMatrixWorld(); if (window.__m !== t.n + ':' + t.k) { window.__m = t.n + ':' + t.k; window.__o = Math.random() < 0.12 ? 0.5 : (Math.random() - 0.5) * 0.2; }
    const k = v.ball.position.clone().set(pl.x + __o, pl.y, pl.z).project(v.cam); bote.ptr.x = ((k.x + 1) / 2) * innerWidth; bote.ptr.y = ((1 - k.y) / 2) * innerHeight; } }, 8); };
for (const [name, cfg] of [['directa', '{}'], ['solo TURN', "{iceTransportPolicy:'relay'}"], ['solo respaldo', "{iceTransportPolicy:'relay',iceServers:[]}"]]) {
  const P = [];
  for (const n of ['Ana', 'Beto']) { const c = await b.newContext({ viewport: { width: 390, height: 780 } }); const q = await c.newPage(); q.on('pageerror', (e) => out('ERR', n, e.message)); await q.addInitScript(LITE + patch(cfg)); await q.goto('http://localhost:8070/'); await q.waitForFunction(() => window.bote, null, { timeout: 30000 }); await q.evaluate((n) => { bote.view.r.render = () => {}; bote.conf.name = n; }, n); await q.evaluate(PILOT); P.push(q); }
  const [a, x] = P;
  try {
    await a.evaluate(() => document.getElementById('starthost').click()); await a.waitForFunction(() => bote.mode === 'play', null, { timeout: 20000 });
    const code = await a.evaluate(() => { document.getElementById('resume').click(); return bote.link.code; }); await a.waitForTimeout(4000);
    const t = Date.now(); await x.evaluate((c) => { document.getElementById('code').value = c; document.getElementById('startjoin').click(); }, code);
    await x.waitForFunction(() => bote.mode === 'play', null, { timeout: 40000 }); const via = await x.evaluate(() => (bote.link.slow ? 'respaldo ' : 'WebRTC'));
    await a.waitForTimeout(30000);
    const la = await a.evaluate(() => __log), lb = await x.evaluate(() => __log), ping = await a.evaluate(() => [...bote.table.people.values()].map((p) => p.name + ' ' + p.ping + 'ms').join(', '));
    out(`PARTIDA ${name}: entra en ${((Date.now() - t - 30000) / 1000).toFixed(1)} s por ${via} | ${ping} | puntos ${la.length}, jugadas ${la.map((l) => l.split(' ')[3]).join(',')} | discrepancias ${lb.filter((l) => !la.includes(l)).length}`);
  } catch (e) { out(`PARTIDA ${name}: FALLA`, await x.evaluate(() => document.getElementById('errtitle').textContent + ' / ' + document.getElementById('waittext').textContent), e.message.slice(0, 80)); }
  for (const q of P) await q.context().close();
}
await b.close();
