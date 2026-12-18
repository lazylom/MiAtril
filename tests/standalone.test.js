/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
// Prueba la version independiente (docs/) servida por http: instalable, sin conexion, IA con API key propia (API simulada).
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const DOCS = path.resolve(__dirname, '../docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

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
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // API simulada
  const apiCalls = [];
  let apiMode = 'photo';
  await page.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const body = JSON.parse(req.postData());
    apiCalls.push({ headers: req.headers(), body });
    if (apiMode === 'badkey') return route.fulfill({ status: 401, headers: cors, contentType: 'application/json', body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }) });
    let content;
    if (apiMode === 'photo') {
      content = [{ type: 'text', text: '```json\n' + JSON.stringify({ title: 'Desde foto', artist: 'Yo', capo: 0, hasChords: true, text: 'La   Mi\nHola mundo cruel', warnings: [] }) + '\n```' }];
    } else {
      content = [
        { type: 'text', text: 'Voy a buscar {los acordes} de esta cancion.' },
        { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } },
        { type: 'web_search_tool_result', tool_use_id: 's1', content: [] },
        { type: 'text', text: JSON.stringify({ identified: true, title: 'Cancion Web', artist: 'Grupo', confidence: 'alta', key: 'La', capo: 0, text: 'La   Mi\nHola mundo cruel', sources: [{ title: 'Fuente', url: 'https://example.com/x' }], warnings: [] }) }
      ];
    }
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', content, stop_reason: 'end_turn' }) });
  });

  await page.goto(base);
  await page.waitForSelector('.row');
  check('titulo', (await page.title()) === 'Mi Atril');
  check('3 ejemplos publicos', (await page.locator('.row').count()) === 3);
  check('manifest enlazado', (await page.locator('link[rel=manifest]').count()) === 1);
  const mani = await (await ctx.request.get(base + 'manifest.webmanifest')).json();
  const iconsOk = await Promise.all(mani.icons.map(async (i) => (await ctx.request.get(base + i.src)).status() === 200));
  check('iconos del manifest existen', iconsOk.every(Boolean));
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  check('service worker activo', await page.evaluate(() => !!navigator.serviceWorker.controller || navigator.serviceWorker.ready.then((r) => !!r.active)));
  await page.reload();
  await page.waitForSelector('.row');
  check('sin letras privadas', !(await page.content()).includes('Despedida de primaria'));

  // sin conexion
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('.row');
  check('funciona sin conexion', (await page.locator('.row').count()) === 3);
  await ctx.setOffline(false);

  // IA: apagada por defecto
  check('sin clave: no hay Desde foto', (await page.getByRole('button', { name: 'Desde foto' }).count()) === 0);
  await page.getByRole('button', { name: 'Activar IA' }).click();
  await page.waitForSelector('#ai-key');
  await page.fill('#ai-key', 'sk-ant-prueba');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForFunction(() => /activada/i.test(document.querySelector('[role=status]').innerText));
  await page.screenshot({ path: '/tmp/cancionero-shots/s-ajustes-ia.png' });
  check('clave guardada localmente', await page.evaluate(() => JSON.parse(localStorage.getItem('cancionero.ai')).key === 'sk-ant-prueba'));
  await page.getByLabel('Volver a la biblioteca').click();
  await page.waitForSelector('button:has-text("Desde foto")');
  check('con clave: aparece Desde foto', true);

  // foto -> API
  await page.getByRole('button', { name: 'Desde foto' }).click();
  await page.setInputFiles('#photos', [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }]);
  await page.getByRole('button', { name: 'Leer con IA' }).click();
  await page.waitForSelector('#f-title');
  const c1 = apiCalls[0];
  check('headers de la API', c1.headers['x-api-key'] === 'sk-ant-prueba' && c1.headers['anthropic-version'] === '2023-06-01' && c1.headers['anthropic-dangerous-direct-browser-access'] === 'true');
  check('modelo por defecto', c1.body.model === 'claude-sonnet-5-5');
  const first = c1.body.messages[0].content[0];
  check('imagen enviada en base64 jpeg', first.type === 'image' && first.source.media_type === 'image/jpeg' && first.source.data.length > 20);
  check('foto sin herramienta web', !c1.body.tools);
  check('respuesta con ```json procesada', (await page.inputValue('#f-title')) === 'Desde foto' && /Hola mundo/.test(await page.inputValue('#f-body')));

  // buscar acordes con web
  apiMode = 'web';
  await page.fill('#f-body', 'Hola mundo cruel');
  await page.getByRole('button', { name: 'Buscar acordes con IA' }).click();
  await page.waitForFunction(() => /Cancion Web/.test(document.querySelector('.aipanel').innerText));
  const c2 = apiCalls[1];
  check('busqueda web pedida a la API', c2.body.tools && c2.body.tools[0].name === 'web_search');
  check('usa solo el texto final (ignora la narracion)', /Cancion Web/.test(await page.locator('.aipanel').innerText()));
  check('fuente https mostrada', (await page.locator('.aipanel a').count()) === 1);

  // clave invalida
  apiMode = 'badkey';
  await page.getByRole('button', { name: 'Descartar' }).click();
  await page.getByRole('button', { name: 'Buscar acordes con IA' }).click();
  await page.waitForFunction(() => /API key/.test(document.querySelector('.aipanel').innerText));
  check('clave invalida: mensaje claro', /Ajustes de IA/.test(await page.locator('.aipanel').innerText()));

  // busqueda web desactivada en ajustes
  await page.getByLabel('Cancelar').click();
  await page.getByRole('button', { name: 'Ajustes de IA' }).click();
  await page.locator('#ai-web').uncheck();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForTimeout(150);
  apiMode = 'photo';
  await page.getByLabel('Volver a la biblioteca').click();
  await page.getByRole('button', { name: 'Nueva canción' }).click();
  await page.fill('#f-body', 'Hola mundo cruel');
  await page.getByRole('button', { name: 'Buscar acordes con IA' }).click();
  await page.waitForTimeout(400);
  check('sin busqueda web si se desactiva', apiCalls.length >= 4 && !apiCalls[apiCalls.length - 1].body.tools, JSON.stringify(apiCalls.length));
  await page.getByLabel('Cancelar').click();

  // borrar clave
  await page.getByRole('button', { name: 'Ajustes de IA' }).click();
  await page.getByRole('button', { name: 'Borrar clave' }).click();
  await page.waitForFunction(() => !localStorage.getItem('cancionero.ai'));
  await page.getByLabel('Volver a la biblioteca').click();
  await page.waitForSelector('button:has-text("Activar IA")');
  check('borrar clave desactiva la IA', (await page.getByRole('button', { name: 'Desde foto' }).count()) === 0);

  // PDF por descarga normal del navegador
  await page.locator('.row').first().click();
  await page.waitForSelector('#reader .ln');
  await page.getByLabel('Más opciones').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('Exportar a PDF').click()]);
  check('PDF se descarga como archivo', /\.pdf$/.test(dl.suggestedFilename()), dl.suggestedFilename());

  // la biblioteca sobrevive a recargar
  await page.goto(base + '#lista');
  await page.waitForSelector('.row');
  await page.screenshot({ path: '/tmp/cancionero-shots/s-lista.png' });
  check('sin errores de consola', errors.filter((e) => !/Failed to load resource/.test(e)).length === 0, errors.join(' | '));
  await b.close(); server.close();
  console.log(fails ? 'FALLOS ' + fails : 'STANDALONE OK');
  process.exit(fails ? 1 : 0);
})();
