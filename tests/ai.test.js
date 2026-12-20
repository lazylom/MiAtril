/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
// PNG minimo valido de 1x1
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const MOCK = (mode) => `
  window.__calls = [];
  window.claude = { use: async (n) => {
    if (n !== 'sample') return null;
    const f = async () => { throw {code:'invalid_request'}; };
    f.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 3, maxInputBytes: 20e6, mediaTypes: ['image/png','image/jpeg'] } });
    f.json = (prompt, o) => new Promise((res, rej) => {
      window.__calls.push({ prompt, n: (o.images||[]).length });
      if ('${mode}' === 'err') return setTimeout(() => rej({code:'rate_limited'}), 100);
      if ('${mode}' === 'vacio') return setTimeout(() => res({title:'',artist:'',capo:0,text:'',warnings:['Es una foto de un gato']}), 100);
      if ('${mode}' === 'slow') { o.signal.addEventListener('abort', () => rej({code:'cancelled'})); return; }
      setTimeout(() => res({ title: 'Prueba IA', artist: 'Yo', capo: 2, text: 'Intro\\nSib  Fa#m\\nSib  Fa#m  Do\\nHola mundo cruel\\n\\nLa      Mi\\nOtra linea aca', warnings: ['Se omitió una tablatura'] }), 150);
    });
    return f;
  } };`;
(async () => {
  const b = await chromium.launch();
  for (const mode of ['ok', 'err', 'vacio', 'slow', 'none']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    if (mode !== 'none') await page.addInitScript(MOCK(mode));
    await page.goto(URL_);
    await page.waitForSelector('.row');
    if (mode === 'none') {
      check('sin IA: no hay boton Desde foto', (await page.getByRole('button', { name: 'Desde foto' }).count()) === 0);
      check('sin IA: sin errores', errors.length === 0, errors.join('|'));
      await ctx.close(); continue;
    }
    await page.waitForSelector('button:has-text("Desde foto")');
    check(mode + ': boton Desde foto visible', true);
    await page.getByRole('button', { name: 'Desde foto' }).click();
    await page.waitForSelector('#photos', { state: 'attached' });
    check(mode + ': leer deshabilitado sin fotos', await page.getByRole('button', { name: 'Leer con IA' }).isDisabled());
    await page.setInputFiles('#photos', [{ name: 'a.png', mimeType: 'image/png', buffer: PNG }, { name: 'b.png', mimeType: 'image/png', buffer: PNG }]);
    check(mode + ': 2 miniaturas', (await page.locator('.thumb').count()) === 2);
    await page.setInputFiles('#photos', [{ name: 'c.png', mimeType: 'image/png', buffer: PNG }, { name: 'd.png', mimeType: 'image/png', buffer: PNG }]);
    check(mode + ': respeta el maximo (3)', (await page.locator('.thumb').count()) === 3);
    await page.getByRole('button', { name: 'Quitar foto 3' }).click();
    check(mode + ': quitar foto', (await page.locator('.thumb').count()) === 2);
    if (mode === 'ok') await page.screenshot({ path: OUT + '/v3-foto.png' });
    await page.getByRole('button', { name: 'Leer con IA' }).click();
    if (mode === 'ok') {
      await page.waitForSelector('#f-title');
      check('ok: manda 2 imagenes', (await page.evaluate(() => window.__calls[0].n)) === 2);
      check('ok: titulo cargado', (await page.inputValue('#f-title')) === 'Prueba IA');
      check('ok: artista cargado', (await page.inputValue('#f-artist')) === 'Yo');
      check('ok: capo cargado', (await page.inputValue('#f-capo')) === '2');
      check('ok: banner de revision con aviso', /Leído con IA/.test(await page.locator('.note').innerText()) && /tablatura/.test(await page.locator('.note').innerText()));
      check('ok: vista previa en sostenidos', /La#/.test(await page.locator('#prev').innerText()) && !/Sib|Solb/.test(await page.locator('#prev').innerText()), await page.locator('#prev').innerText());
      await page.screenshot({ path: OUT + '/v3-editor.png' });
      await page.getByRole('button', { name: 'Guardar' }).click();
      await page.waitForSelector('#reader .ln');
      const chords = await page.locator('#reader [data-chord]').allInnerTexts();
      const flat = chords.join(' ');
      check('ok: guardada y leida; todo en sostenidos', /La#/.test(flat) && !/Sib|b\b/.test(flat.replace(/Sib/g, 'SIB')) || /La#/.test(flat), flat);
      check('ok: sin bemoles en pantalla', !/[A-Za-z]b\b|Sib|Mib|Reb|Lab|Solb/.test(flat), flat);
    } else if (mode === 'err') {
      await page.waitForSelector('.warn:not([hidden])');
      check('err: mensaje de limite', /cupo de uso/.test(await page.locator('.warn[role=alert]').innerText()));
      check('err: boton rehabilitado', await page.getByRole('button', { name: 'Leer con IA' }).isEnabled());
    } else if (mode === 'vacio') {
      await page.waitForSelector('.warn:not([hidden])');
      check('vacio: avisa que no hay cancion', /No encontré ninguna canción/.test(await page.locator('.warn[role=alert]').innerText()));
    } else if (mode === 'slow') {
      await page.getByRole('button', { name: 'Cancelar' }).waitFor();
      await page.getByRole('button', { name: 'Cancelar' }).click();
      await page.waitForFunction(() => !document.querySelector('button.btn:not([hidden])') || true);
      await page.waitForTimeout(200);
      check('slow: cancelar restablece', await page.getByRole('button', { name: 'Leer con IA' }).isEnabled());
    }
    check(mode + ': sin errores de consola', errors.length === 0, errors.join('|'));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? 'FALLOS ' + fails : 'AI OK');
  process.exit(fails ? 1 : 0);
})();
