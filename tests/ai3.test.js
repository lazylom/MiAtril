/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const MOCK = `
  window.__calls = [];
  window.claude = { use: async (n) => {
    if (n !== 'sample') return null;
    const f = async () => { throw {code:'invalid_request'}; };
    f.limits = async () => ({ maxPromptBytes: 262144, webSearch: true, images: { maxCount: 3, maxInputBytes: 20e6, mediaTypes: ['image/png'] } });
    f.json = (prompt, o) => new Promise((res) => {
      window.__calls.push({ prompt, n: (o.images||[]).length });
      if (o.images) return setTimeout(() => res({ title:'Solo letra', artist:'', capo:0, hasChords:false, text:'Hola mundo cruel\\nAdios mundo feliz\\n\\nCanta canta', warnings:[] }), 80);
      setTimeout(() => res({identified:true,title:'Solo letra',artist:'Grupo',confidence:'alta',key:'La',capo:0,
        text:'Verso\\nLa        Mi\\nHola mundo cruel\\nSol#m      Do\\nAdios mundo feliz\\n\\nEstribillo\\nLa   Mi\\nCanta canta',sources:[],warnings:[]}), 80);
    });
    return f;
  } };`;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(MOCK);
  await page.goto(URL_);
  await page.waitForSelector('.row');
  await page.getByRole('button', { name: 'Desde foto' }).click();
  await page.setInputFiles('#photos', [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }]);
  await page.getByRole('button', { name: 'Leer con IA' }).click();
  await page.waitForSelector('#f-body');
  const p1 = await page.evaluate(() => window.__calls[0].prompt);
  check('foto: pide aceptar letra sin acordes', /hasChords/.test(p1) && /solo letra/.test(p1));
  check('foto: acepta la imagen sin acordes (editor con la letra)', /Hola mundo cruel/.test(await page.inputValue('#f-body')));
  check('foto: avisa que no tenia acordes', /no tenía acordes/.test(await page.locator('.note').innerText()));
  check('foto: no busca acordes sola', (await page.evaluate(() => window.__calls.length)) === 1);
  await page.screenshot({ path: '/tmp/cancionero-shots/v5-sinacordes.png' });
  await page.getByRole('button', { name: 'Buscar los acordes con IA' }).click();
  await page.waitForFunction(() => window.__calls.length === 2);
  const p2 = await page.evaluate(() => window.__calls[1].prompt);
  check('busqueda: pide separar estrofas y secciones', /línea en blanco entre estrofas/.test(p2) && /Estribillo/.test(p2));
  await page.waitForSelector('button:has-text("Usar estos acordes")');
  await page.getByRole('button', { name: 'Usar estos acordes' }).click();
  const body = await page.inputValue('#f-body');
  check('texto con estrofas separadas', /\n\nEstribillo\n/.test(body), JSON.stringify(body));
  const prev = await page.locator('#prev').innerText();
  check('vista previa con secciones y sostenidos', /ESTRIBILLO/i.test(prev) && /Sol#m/.test(prev), prev);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForSelector('#reader .ln');
  const gaps = await page.evaluate(() => document.querySelectorAll('#reader .gap, #reader .sp, #reader .blank').length);
  await page.screenshot({ path: '/tmp/cancionero-shots/v5-lectura.png' });
  check('sin errores de consola', errors.length === 0, errors.join('|'));
  await b.close();
  console.log(fails ? 'FALLOS ' + fails : 'AI3 OK');
  process.exit(fails ? 1 : 0);
})();
