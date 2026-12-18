/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
// Proveedores de IA de la version independiente, con APIs simuladas (no se usa ninguna clave real).
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DOCS = path.resolve(__dirname, '../docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(DOCS, p);
  if (!f.startsWith(DOCS) || !fs.existsSync(f)) { res.writeHead(404); res.end('no'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  res.end(fs.readFileSync(f));
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (401|404|429)/.test(m.text())) errors.push(m.text()); });

  const calls = [];
  let mode = 'ok';
  const answer = (route, status, json) => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: JSON.stringify(json) });
  async function handler(route, kind) {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const body = JSON.parse(req.postData());
    calls.push({ kind, url: req.url(), headers: req.headers(), body });
    if (mode === 'badkey') return answer(route, 401, { error: { message: 'Incorrect API key provided' } });
    if (mode === 'nomodel') return answer(route, 404, { error: { message: 'The model does not exist' } });
    if (mode === 'rate') return answer(route, 429, { error: { message: 'Too many requests' } });
    if (kind === 'openai') return answer(route, 200, { status: 'completed', output: [
      { type: 'web_search_call', status: 'completed' },
      { type: 'message', content: [{ type: 'output_text', text: 'Busco {algo} en la web.' }] },
      { type: 'web_search_call', status: 'completed' },
      { type: 'message', content: [{ type: 'output_text', text: '```json\n{"ok": true, "v": "openai"}\n```', annotations: [] }] }] });
    if (kind === 'gemini') return answer(route, 200, { candidates: [{ content: { parts: [{ text: 'pienso', thought: true }, { text: '{"ok": true, "v": "gemini"}' }] }, finishReason: 'STOP' }] });
    return answer(route, 200, { choices: [{ message: { content: '{"ok": true, "v": "compat"}' }, finish_reason: 'stop' }] });
  }
  await page.route('https://api.openai.com/**', (r) => handler(r, 'openai'));
  await page.route('https://generativelanguage.googleapis.com/**', (r) => handler(r, 'gemini'));
  await page.route('https://compat.test/**', (r) => handler(r, 'compat'));

  await page.goto(base);
  await page.waitForSelector('.row');

  // ---- migracion de la configuracion de versiones anteriores ----
  await page.evaluate(() => localStorage.setItem('cancionero.ai', JSON.stringify({ key: 'sk-ant-vieja', model: 'claude-x', web: true })));
  await page.goto(base + '?r=' + Math.random());
  await page.waitForSelector('.row');
  check('config vieja: sigue siendo Anthropic con su clave', await page.evaluate(() => { const c = window.CancioneroAI.get(); return c.provider === 'anthropic' && c.key === 'sk-ant-vieja' && c.model === 'claude-x'; }));
  check('config vieja: la IA sigue activa', (await page.getByRole('button', { name: 'Ajustes de IA' }).count()) === 1);

  // ---- se configuran los demas proveedores desde la pantalla de ajustes ----
  await page.getByRole('button', { name: 'Ajustes de IA' }).click();
  await page.waitForSelector('#ai-prov');
  check('selector con 4 proveedores', (await page.locator('#ai-prov option').count()) === 4);
  check('Anthropic preseleccionado y con su clave', (await page.inputValue('#ai-prov')) === 'anthropic' && (await page.inputValue('#ai-key')) === 'sk-ant-vieja');

  await page.selectOption('#ai-prov', 'openai');
  check('OpenAI: campo de clave vacio y modelo sugerido', (await page.inputValue('#ai-key')) === '' && (await page.inputValue('#ai-model')).length > 2);
  await page.fill('#ai-key', 'sk-openai-prueba');
  await page.getByRole('button', { name: 'Probar conexión' }).click();
  await page.waitForFunction(() => /Conexión correcta/.test(document.querySelector('[role=status]').innerText));
  const oc = calls.filter((c) => c.kind === 'openai').pop();
  check('OpenAI: va a /v1/responses', /\/v1\/responses$/.test(oc.url), oc.url);
  check('OpenAI: Bearer con la clave', oc.headers.authorization === 'Bearer sk-openai-prueba');
  check('OpenAI: input con mensaje de usuario', Array.isArray(oc.body.input) && oc.body.input[0].role === 'user' && oc.body.input[0].content.some((c) => c.type === 'input_text'));

  await page.selectOption('#ai-prov', 'gemini');
  await page.fill('#ai-key', 'AIza-prueba');
  await page.fill('#ai-model', 'gemini-prueba');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForFunction(() => /activada/i.test(document.querySelector('[role=status]').innerText));

  await page.selectOption('#ai-prov', 'compat');
  check('compatible: pide direccion, modelo y casilla de imagenes', (await page.locator('#ai-base').count()) === 1 && (await page.locator('#ai-vision').count()) === 1);
  check('compatible: sin casilla de busqueda web', (await page.locator('#ai-web').count()) === 0);
  await page.getByRole('button', { name: 'Guardar' }).click();
  check('compatible: exige direccion', /direcci/i.test(await page.locator('main [role=status]').innerText()));
  await page.fill('#ai-base', 'https://compat.test/v1/');
  await page.fill('#ai-key', 'k-compat');
  await page.fill('#ai-model', 'llama-prueba');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForFunction(() => /activada/i.test(document.querySelector('[role=status]').innerText));
  check('se conservan las claves de todos los proveedores', await page.evaluate(() => ['anthropic', 'openai', 'gemini', 'compat'].every((p) => { const c = window.CancioneroAI.get(p); return p === 'compat' ? c.base : c.key; })));
  check('el activo es el ultimo guardado', (await page.evaluate(() => window.CancioneroAI.active())) === 'compat');

  // ---- llamadas reales a traves de sample.json ----
  const run = (prov, opts) => page.evaluate(async ([prov, opts, png]) => {
    const c = window.CancioneroAI.get(prov);
    window.CancioneroAI.set(Object.assign({}, c, { provider: prov }));
    const sm = await window.claude.use('sample');
    const lim = await sm.limits();
    const blob = await (await fetch(png)).blob();
    try { const v = await sm.json('Dame JSON', { images: opts.images ? [blob] : undefined, webSearch: opts.web }); return { v, lim }; }
    catch (e) { return { err: e.code, lim }; }
  }, [prov, opts, PNG]);

  let n = calls.length;
  let r = await run('openai', { images: true, web: true });
  let c = calls[n];
  check('OpenAI: toma el ultimo mensaje y parsea el JSON', r.v && r.v.v === 'openai', JSON.stringify(r));
  check('OpenAI: herramienta web_search', c.body.tools && c.body.tools[0].type === 'web_search');
  check('OpenAI: imagen como input_image con data URL', c.body.input[0].content.some((x) => x.type === 'input_image' && /^data:image\/jpeg;base64,/.test(x.image_url)));
  check('OpenAI: limites con busqueda e imagenes', r.lim.webSearch === true && !!r.lim.images);

  n = calls.length;
  r = await run('gemini', { images: true, web: true });
  c = calls[n];
  check('Gemini: ignora el pensamiento y parsea el JSON', r.v && r.v.v === 'gemini', JSON.stringify(r));
  check('Gemini: URL con el modelo configurado', /\/v1beta\/models\/gemini-prueba:generateContent$/.test(c.url), c.url);
  check('Gemini: clave en x-goog-api-key, no en la URL', c.headers['x-goog-api-key'] === 'AIza-prueba' && !/AIza/.test(c.url));
  check('Gemini: google_search y sin responseMimeType', c.body.tools && c.body.tools[0].google_search && !(c.body.generationConfig && c.body.generationConfig.responseMimeType));
  check('Gemini: imagen como inline_data', c.body.contents[0].parts.some((x) => x.inline_data && x.inline_data.mime_type === 'image/jpeg'));
  n = calls.length;
  await run('gemini', { images: false, web: false });
  check('Gemini: sin busqueda si no se pide', !calls[n].body.tools);

  n = calls.length;
  r = await run('compat', { images: true, web: true });
  c = calls[n];
  check('compatible: parsea el JSON', r.v && r.v.v === 'compat', JSON.stringify(r));
  check('compatible: /chat/completions sin barra doble', c.url === 'https://compat.test/v1/chat/completions', c.url);
  check('compatible: Bearer y modelo', c.headers.authorization === 'Bearer k-compat' && c.body.model === 'llama-prueba');
  check('compatible: nunca manda herramientas aunque se pida busqueda', !c.body.tools);
  check('compatible: imagen como image_url', c.body.messages[0].content.some((x) => x.type === 'image_url' && /^data:image\/jpeg/.test(x.image_url.url)));
  check('compatible: limites sin busqueda web', r.lim.webSearch === false);
  // sin vision
  await page.evaluate(() => { const c = window.CancioneroAI.get('compat'); window.CancioneroAI.set(Object.assign({}, c, { provider: 'compat', vision: false })); });
  n = calls.length;
  r = await run('compat', { images: true, web: false });
  check('compatible sin vision: limites sin imagenes y rechaza fotos', r.lim.images === false && r.err === 'image_rejected' && calls.length === n, JSON.stringify(r));
  await page.goto(base + '?r=' + Math.random());
  await page.waitForSelector('.row');
  check('sin vision: no aparece Desde foto', (await page.getByRole('button', { name: 'Desde foto' }).count()) === 0);
  check('con vision: si aparece', await (async () => { await page.evaluate(() => { const c = window.CancioneroAI.get('compat'); window.CancioneroAI.set(Object.assign({}, c, { provider: 'openai', key: 'sk-openai-prueba' })); }); await page.goto(base + '?r=' + Math.random()); await page.waitForSelector('.row'); return (await page.getByRole('button', { name: 'Desde foto' }).count()) === 1; })());

  // ---- errores ----
  for (const [m, code] of [['badkey', 'bad_key'], ['nomodel', 'model_not_found'], ['rate', 'rate_limited']]) {
    mode = m;
    for (const prov of ['openai', 'gemini', 'compat']) {
      const e = await run(prov, { images: false, web: false });
      check('error ' + m + ' en ' + prov + ' -> ' + code, e.err === code, JSON.stringify(e));
    }
  }
  mode = 'ok';
  // mensajes en la pantalla
  await page.evaluate(() => window.CancioneroAI.set(Object.assign({}, window.CancioneroAI.get('openai'), { provider: 'openai' })));
  await page.goto(base + '?r=' + Math.random());
  await page.waitForSelector('.row');
  mode = 'nomodel';
  await page.getByRole('button', { name: 'Ajustes de IA' }).click();
  await page.getByRole('button', { name: 'Probar conexión' }).click();
  await page.waitForFunction(() => /no reconoce ese modelo/.test(document.querySelector('[role=status]').innerText));
  check('prueba de conexion: avisa si el modelo no existe', true);
  await page.screenshot({ path: '/tmp/cancionero-shots/p3-ajustes.png' });
  mode = 'ok';

  // ---- borrar clave con varios proveedores ----
  await page.selectOption('#ai-prov', 'compat');
  await page.getByRole('button', { name: 'Borrar clave' }).click();
  await page.waitForFunction(() => /Se borró la clave/.test(document.querySelector('[role=status]').innerText));
  check('borrar una clave deja activa otra IA', await page.evaluate(() => !!localStorage.getItem('cancionero.ai') && window.CancioneroAI.get(window.CancioneroAI.active()).key !== ''));
  for (const p of ['openai', 'gemini', 'anthropic']) {
    await page.selectOption('#ai-prov', p);
    await page.getByRole('button', { name: 'Borrar clave' }).click();
    await page.waitForTimeout(150);
  }
  check('sin ninguna clave se borra todo', await page.evaluate(() => !localStorage.getItem('cancionero.ai')));
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await b.close(); server.close();
  process.exit(fails ? 1 : 0);
})();
