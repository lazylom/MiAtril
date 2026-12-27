/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
const LYR = 'Quiero cantar esta cancion\nCon todo mi corazon\n\nVamos todos juntos ya';
const SRC = 'Verso\nLa            Mi\nQuiero cantar esta cancion\nFa#m        Re\nCon todo mi corazon\n\nEstribillo\nLa          Mi\nVamos todos juntos ya';
(async () => {
  const browser = await chromium.launch();
  for (const withAI of [false, true]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => { window.open = (u) => { window.__opened = u; return null; }; });
    if (withAI) await page.addInitScript(() => {
      // IA simulada: reconoce la cancion y "mejora" el resultado
      window.claude = { use: async (n) => {
        if (n !== 'sample') return null;
        const f = async () => { throw { code: 'invalid_request' }; };
        f.limits = async () => ({ maxPromptBytes: 262144, images: false });
        f.json = async (prompt) => new Promise((res) => setTimeout(() => res(/Identificá título/.test(prompt) ? { identified: true, title: 'Mi Cancion', artist: 'Alguien', confidence: 'alta' } : { text: '[Do]Quiero cantar', warnings: ['aviso ia'] }), 40));
        return f;
      } };
    });
    await page.goto(URL_); await page.waitForSelector('.row');
    const tag = withAI ? 'con IA: ' : 'sin IA: ';
    check(tag + 'hay boton en la biblioteca', (await page.locator('#open-wiz').count()) === 1);
    await page.locator('#open-wiz').click(); await page.waitForSelector('#w-lyrics');
    check(tag + 'paso 1 de 4 marcado', (await page.locator('.wiz-steps li.on b').innerText()) === 'Tu letra');
    await page.fill('#w-lyrics', LYR);
    if (withAI) {
      const has = (await page.locator('#w-identify').count()) === 1;
      check(tag + 'aparece "Reconocer con IA"', has);
      if (has) { await page.locator('#w-identify').click(); await page.waitForFunction(() => /Parece ser/.test(document.querySelector('#w-msg').textContent), null, { timeout: 4000 }).catch(() => {}); check(tag + 'reconoce y completa titulo y artista', (await page.inputValue('#w-title')) === 'Mi Cancion' && (await page.inputValue('#w-artist')) === 'Alguien', await page.locator('#w-msg').innerText()); }
    } else {
      check(tag + 'sin IA no hay boton de reconocer', (await page.locator('#w-identify').count()) === 0);
      await page.fill('#w-title', 'Mi Cancion'); await page.fill('#w-artist', 'Alguien');
    }
    await page.locator('#w-next1').click(); await page.waitForSelector('#w-search');
    check(tag + 'paso 2', (await page.locator('.wiz-steps li.on b').innerText()) === 'Buscar acordes');
    check(tag + 'la busqueda trae titulo y artista', /Mi Cancion Alguien acordes/.test(await page.inputValue('#w-query')));
    await page.locator('#w-search').click();
    const op = await page.evaluate(() => window.__opened);
    check(tag + 'abre DuckDuckGo en otra pestaña', /^https:\/\/duckduckgo\.com\/\?q=Mi%20Cancion%20Alguien%20acordes$/.test(op), op);
    await page.locator('#w-search-tab').click();
    check(tag + 'busqueda de tablatura', /tablatura$/.test(await page.evaluate(() => window.__opened)));
    await page.locator('#w-next2').click(); await page.waitForSelector('#w-source');
    await page.locator('#w-merge').click();
    check(tag + 'sin texto pegado no avanza', (await page.locator('#w-msg3').innerText()).length > 0 && (await page.locator('#w-result').count()) === 0);
    await page.fill('#w-source', SRC); await page.locator('#w-merge').click(); await page.waitForSelector('#w-result');
    const res = await page.inputValue('#w-result');
    check(tag + 'resultado: acordes sobre tu letra', /\[La\]Quiero cantar \[Mi\]esta cancion/.test(res) && /\[Fa#m\]Con todo mi \[Re\]corazon/.test(res) && /\{comment: Estribillo\}/.test(res), res);
    check(tag + 'resumen de lineas', /3 de 3 líneas/.test(await page.locator('#w-summary').innerText()), await page.locator('#w-summary').innerText());
    check(tag + 'tu letra a la vista', (await page.inputValue('#w-mine')) === LYR);
    check(tag + 'sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: OUT + '/asistente-' + (withAI ? 'ia' : 'sin-ia') + '.png' });
    if (withAI) {
      await page.locator('#w-ai').click(); await page.waitForFunction(() => document.querySelector('#w-undo'), null, { timeout: 4000 }).catch(() => {});
      check(tag + 'mejorar con IA reemplaza y avisa', /^\[Do\]Quiero cantar/.test(await page.inputValue('#w-result')) && /revisá/.test(await page.locator('#w-warns').innerText()));
      await page.locator('#w-undo').click(); await page.waitForSelector('#w-result');
      check(tag + 'volver a la version automatica', /\[La\]Quiero cantar \[Mi\]esta cancion/.test(await page.inputValue('#w-result')));
    }
    await page.fill('#w-result', res + '\n(editado)');
    await page.locator('#w-use').click(); await page.waitForSelector('#f-body');
    const body = await page.inputValue('#f-body');
    check(tag + 'pasa al editor con titulo, artista y acordes', (await page.inputValue('#f-title')) === 'Mi Cancion' && (await page.inputValue('#f-artist')) === 'Alguien' && /\(editado\)/.test(body) && /\[La\]Quiero/.test(body), body.slice(0, 80));
    check(tag + 'sin errores', errors.length === 0, errors.join('|'));
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? fails + ' fallaron' : 'todo bien'); process.exit(fails ? 1 : 0);
})();
