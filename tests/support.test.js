/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
(async () => {
  const browser = await chromium.launch();
  // 1) sin enlaces: no aparece nada (se vacia la lista en una copia)
  const emptyPath = path.resolve(__dirname, '../dist/support-empty.html');
  fs.writeFileSync(emptyPath, fs.readFileSync(path.resolve(__dirname, '../dist/test.html'), 'utf8').replace(/var SUPPORT = \[[^;]*\];/, 'var SUPPORT = [];'));
  const EMPTY = 'file://' + emptyPath;
  let page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(EMPTY); await page.waitForSelector('.row');
  await page.getByRole('button', { name: 'Más' }).click();
  check('vacio: no hay "Apoyar el proyecto" en Más', (await page.getByText('Apoyar el proyecto').count()) === 0);
  await page.goto(EMPTY + '#apoyar'); await page.waitForTimeout(300);
  check('vacio: #apoyar vuelve a Más', (await page.evaluate(() => location.hash)) === '#mas');
  // 2) con enlaces: se inyectan en la pagina (mismo reemplazo que build.py) ; solo https
  let html = fs.readFileSync(path.resolve(__dirname, '../dist/test.html'), 'utf8');
  const links = [{ label: 'Ko-fi', url: 'https://ko-fi.com/ejemplo' }, { label: 'Mala', url: 'javascript:alert(1)' }, { label: 'Http', url: 'http://x.org' }];
  html = html.replace(/var SUPPORT = \[[^;]*\];/, 'var SUPPORT = ' + JSON.stringify(links) + ';');
  const tmp = path.resolve(__dirname, '../dist/support-test.html'); fs.writeFileSync(tmp, html);
  page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + tmp); await page.waitForSelector('.row');
  await page.getByRole('button', { name: 'Más' }).click();
  await page.getByText('Apoyar el proyecto').first().click();
  await page.waitForSelector('a.row');
  const as = await page.locator('a.row').evaluateAll((n) => n.map((a) => [a.textContent, a.href, a.rel, a.target]));
  check('solo queda el enlace https valido', as.length === 1 && as[0][1] === 'https://ko-fi.com/ejemplo', JSON.stringify(as));
  check('enlace externo con noopener', /noopener/.test(as[0][2]) && as[0][3] === '_blank');
  check('sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.screenshot({ path: (process.env.SHOTS || '/tmp/cancionero-shots') + '/apoyar.png' });
  await page.getByLabel('Volver a Más').click();
  check('volver lleva a Más', (await page.evaluate(() => location.hash)) === '#mas');
  fs.unlinkSync(tmp); fs.unlinkSync(emptyPath);
  check('sin errores', errors.length === 0, errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FALLAS' : 'todo ok'); process.exit(fails ? 1 : 0);
})();
