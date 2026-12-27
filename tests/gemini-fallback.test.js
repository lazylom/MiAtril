/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
// Gemini gratis: la busqueda web (google_search) se rechaza al instante con 429 pero el modelo sin herramientas anda.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const DOCS = path.resolve(__dirname, '../docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, p);
  if (!f.startsWith(DOCS) || !fs.existsSync(f)) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
});
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const calls = []; let mode = 'free';
  await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = JSON.parse(req.postData()); calls.push(body);
    const ans = (status, json) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(json) });
    if (body.tools && mode === 'free') return ans(429, { error: { message: 'Quota exceeded for metric: grounding requests, limit: 0' } });
    if (mode === 'allrate') return ans(429, { error: { message: 'Quota exceeded for generate_content_free_tier_requests' } });
    return ans(200, { candidates: [{ content: { parts: [{ text: '{"identified": true, "title": "X", "text": "[La]hola", "sources": [{"title":"a","url":"https://a.b"}], "warnings": []}' }] }, finishReason: 'STOP' }] });
  });
  await page.goto(base); await page.waitForSelector('.row');
  const run = (web) => page.evaluate(async (web) => {
    window.CancioneroAI.set({ provider: 'gemini', key: 'AIzaFAKE', model: 'gemini-x', web: true });
    const sm = await window.claude.use('sample');
    const lim = await sm.limits();
    try { return { v: await sm.json('Dame JSON', { webSearch: web }), lim }; } catch (e) { return { err: e.code, lim }; }
  }, web);
  let r = await run(true);
  check('con busqueda rechazada, igual responde (reintento sin busqueda)', r.v && r.v.title === 'X', JSON.stringify(r));
  check('hizo 2 pedidos: con herramienta y sin ella', calls.length === 2 && !!calls[0].tools && !calls[1].tools, JSON.stringify(calls.map((c) => !!c.tools)));
  check('avisa que respondió sin buscar', r.v.warnings.some((w) => /sin buscar/.test(w)), JSON.stringify(r.v.warnings));
  check('no deja fuentes inventadas', Array.isArray(r.v.sources) && r.v.sources.length === 0);
  r = await run(true);
  check('la segunda vez ya no insiste con la busqueda (1 solo pedido mas)', calls.length === 3 && !calls[2].tools, String(calls.length));
  check('los limites dejan de ofrecer busqueda web', r.lim.webSearch === false);
  // si tambien el modelo sin herramientas esta agotado, el error es el real
  mode = 'allrate';
  const r2 = await page.evaluate(async () => { const sm = await window.claude.use('sample'); try { await sm.json('x', { webSearch: false }); return 'ok'; } catch (e) { return e.code; } });
  check('cupo realmente agotado: se informa rate_limited', r2 === 'rate_limited', r2);
  check('sin errores de pagina', errors.length === 0, errors.join('|'));
  await b.close(); server.close();
  console.log(fails ? fails + ' fallaron' : 'todo bien'); process.exit(fails ? 1 : 0);
})();
