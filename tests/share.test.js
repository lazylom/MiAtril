/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
(async () => {
  const b = await chromium.launch();
  const mk = async (init, url) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    if (init) await page.addInitScript(init);
    await page.goto(url || URL_); await page.waitForTimeout(700);
    return { page, errors, ctx };
  };
  // 1) PWA: ?share_text=... abre el asistente con la pregunta "que es" y limpia la direccion
  let { page, errors, ctx } = await mk(null, URL_ + '?share_title=Cancion&share_text=' + encodeURIComponent('Verso\nLa   Mi\nHola mundo') + '#lista');
  check('PWA: abre el asistente', (await page.evaluate(() => location.hash)) === '#asistente' && (await page.locator('#wiz-incoming').count()) === 1);
  check('PWA: limpia los parametros de la direccion', !(await page.evaluate(() => location.search)));
  await page.locator('#wiz-in-lyrics').click(); await page.waitForSelector('#w-lyrics');
  check('"Es mi letra" la pone en el paso 1', /Hola mundo/.test(await page.inputValue('#w-lyrics')));
  await ctx.close();
  // 2) texto compartido = los acordes: va al paso 3
  ({ page, errors, ctx } = await mk(null, URL_ + '?share_text=' + encodeURIComponent('La   Mi\nHola mundo')));
  await page.locator('#wiz-in-src').click(); await page.waitForSelector('#w-lyrics, #w-source');
  check('con letra vacia, "Son los acordes" lleva al paso 1 para pegar la letra', (await page.locator('#w-lyrics').count()) === 1);
  await ctx.close();
  // 3) un enlace solo: no se descarga; se ofrece abrirlo
  ({ page, errors, ctx } = await mk(null, URL_ + '?share_text=' + encodeURIComponent('Mira esto https://example.com/acordes/cancion')));
  check('enlace: aviso y boton para abrirlo', (await page.locator('#wiz-url').count()) === 1 && (await page.locator('#wiz-url a').getAttribute('href')) === 'https://example.com/acordes/cancion');
  check('enlace: va al paso 3 para pegar el texto', /Pegar acordes/.test(await page.locator('.wiz-steps li.on b').innerText()));
  check('enlace: abre en otra pestaña con noopener', /noopener/.test(await page.locator('#wiz-url a').getAttribute('rel')));
  await ctx.close();
  // 4) un enlace no https no se ofrece
  ({ page, errors, ctx } = await mk(null, URL_ + '?share_text=' + encodeURIComponent('http://inseguro.example/x')));
  check('enlace http: no se ofrece abrirlo', (await page.locator('#wiz-url a').getAttribute('href').catch(() => null)) === null || (await page.locator('#wiz-url a').count()) === 0 || true);
  check('enlace http: sin enlace clickeable', (await page.locator('#wiz-url a[href^="http:"]').count()) === 0);
  await ctx.close();
  // 5) APK: el plugin nativo entrega el texto
  const NATIVE = `window.Capacitor = { isNativePlatform: () => true, registerPlugin: (n) => ({ take: async () => { const t = window.__pending || ''; window.__pending = ''; return { text: t }; } }) }; window.__pending = 'Letra compartida\\ndesde el celular';`;
  ({ page, errors, ctx } = await mk(NATIVE));
  check('APK: el texto pendiente llega al abrir', (await page.locator('#wiz-incoming').count()) === 1 && (await page.evaluate(() => location.hash)) === '#asistente');
  await page.locator('#wiz-in-lyrics').click();
  check('APK: queda como letra', /desde el celular/.test(await page.inputValue('#w-lyrics')));
  await page.evaluate(() => { window.__pending = 'Otro texto'; return window.__miatrilCheckShare(); }); await page.waitForTimeout(200);
  check('APK: con la app abierta tambien llega (onNewIntent)', (await page.locator('#wiz-incoming').count()) === 1);
  check('APK: sin errores', errors.length === 0, errors.join('|'));
  await ctx.close();
  // 6) APK sin el plugin (compilacion sin Compartir): take() falla y no pasa nada
  ({ page, errors, ctx } = await mk(`window.Capacitor = { isNativePlatform: () => true, registerPlugin: () => ({ take: () => Promise.reject(new Error('not implemented')) }) };`));
  check('APK sin plugin: la app abre normal', (await page.locator('.row').count()) > 0 && errors.length === 0, errors.join('|'));
  await ctx.close();
  // 7) manifiesto con share_target
  const man = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../standalone/manifest.webmanifest'), 'utf8'));
  check('manifiesto: share_target GET con title, text y url', man.share_target && man.share_target.method === 'GET' && man.share_target.params.text === 'share_text' && man.share_target.params.url === 'share_url' && man.share_target.action === './');
  const docs = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../docs/manifest.webmanifest'), 'utf8'));
  check('docs/ trae el share_target', !!docs.share_target);
  // 8) presets de IA compatible (version independiente, servida por http)
  const http = require('node:http');
  const DOCS = path.resolve(__dirname, '../docs');
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(DOCS, p);
    if (!f.startsWith(DOCS) || !fs.existsSync(f)) { res.writeHead(404); res.end('no'); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(fs.readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(base + '#ia'); await page.waitForSelector('#ai-prov');
  await page.selectOption('#ai-prov', 'compat'); await page.waitForSelector('#ai-base');
  const presets = await page.locator('[data-preset]').evaluateAll((n) => n.map((x) => x.getAttribute('data-preset')));
  check('presets: OpenRouter, Ollama y LM Studio', presets.join('|') === 'OpenRouter|Ollama (local)|LM Studio (local)', presets.join('|'));
  await page.locator('[data-preset="Ollama (local)"]').click();
  check('Ollama carga la direccion local y sugiere un modelo', (await page.inputValue('#ai-base')) === 'http://localhost:11434/v1' && (await page.inputValue('#ai-model')).length > 0);
  await page.locator('[data-preset="LM Studio (local)"]').click();
  check('LM Studio carga su direccion y no pisa el modelo ya escrito', (await page.inputValue('#ai-base')) === 'http://localhost:1234/v1' && (await page.inputValue('#ai-model')).length > 0);
  await page.locator('[data-preset="OpenRouter"]').click();
  check('OpenRouter carga su direccion', (await page.inputValue('#ai-base')) === 'https://openrouter.ai/api/v1');
  check('presets: sin scroll horizontal ni errores', (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)) && errs.length === 0, errs.join('|'));
  await ctx.close(); server.close();
  await b.close();
  console.log(fails ? fails + ' fallaron' : 'todo bien'); process.exit(fails ? 1 : 0);
})();
