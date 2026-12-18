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
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_);
  await page.waitForSelector('.row');
  await page.locator('.row').last().click();
  await page.waitForSelector('#reader .ln');
  const noH = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  // tira de formas al inicio
  const pos = await page.evaluate(() => { const s = document.querySelector('.stripwrap'), r = document.getElementById('reader'); return s && r ? (s.compareDocumentPosition(r) & 4 ? 'start' : 'end') : 'none'; });
  check('tira de acordes al inicio', pos === 'start', pos);
  check('tira tiene diagramas', (await page.locator('.stripwrap .cd svg').count()) >= 3);
  // tocar un acorde en la letra
  await page.locator('#reader [data-chord]').first().click();
  await page.waitForSelector('.sheet-p');
  check('hoja con diagrama grande', (await page.locator('.sheet-p svg').count()) >= 1);
  check('hoja con texto de digitación', /traste|cuerda|al aire|x/i.test(await page.locator('.sheet-p').innerText()));
  await page.screenshot({ path: OUT + '/v2-sheet.png' });
  await page.keyboard.press('Escape');
  await page.waitForSelector('.sheet-p', { state: 'detached' });
  check('Escape cierra la hoja', (await page.locator('.sheet-p').count()) === 0);
  // al final
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'Al final' }).click();
  const pos2 = await page.evaluate(() => { const s = document.querySelector('.stripwrap'), r = document.getElementById('reader'); return s.compareDocumentPosition(r) & 2 ? 'end' : 'start'; });
  check('tira de acordes al final', pos2 === 'end', pos2);
  await page.getByRole('button', { name: 'Al inicio' }).click();
  await page.getByRole('button', { name: 'Ajustes' }).click();
  // velocidad
  await page.getByRole('button', { name: 'Autoscroll' }).click();
  await page.waitForSelector('#spd');
  const v0 = await page.inputValue('#spd');
  await page.getByRole('button', { name: 'Más rápido' }).click();
  await page.getByRole('button', { name: 'Más rápido' }).click();
  const v1 = await page.inputValue('#spd');
  check('velocidad sube con +', +v1 === +v0 + 2, v0 + '->' + v1);
  await page.locator('#spd').focus();
  await page.touchscreen; 
  const y0 = await page.evaluate(() => scrollY);
  await page.waitForTimeout(1500);
  const y1 = await page.evaluate(() => scrollY);
  check('autoscroll sigue avanzando tras tocar la velocidad', y1 > y0, y0 + '->' + y1);
  await page.screenshot({ path: OUT + '/v2-speed.png' });
  await page.getByRole('button', { name: 'Más lento' }).click();
  check('+/- no detiene el scroll', await page.evaluate(() => scrollY) > y1 - 1);
  check('sin scroll horizontal', await noH());
  // sostenidos: nueva canción con bemoles y sostenidos mezclados
  await page.getByRole('button', { name: 'Volver a la biblioteca' }).click();
  await page.waitForSelector('.row');
  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(fails ? 'FALLOS ' + fails : 'UI2 OK');
  process.exit(fails ? 1 : 0);
})();
