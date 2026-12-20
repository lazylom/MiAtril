/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
const css = (page, v) => page.evaluate((v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim(), v);
(async () => {
  const browser = await chromium.launch();
  const errors = [];
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL_); await page.waitForSelector('.row');
    await page.getByRole('button', { name: 'Más' }).click();
    await page.waitForSelector('.sw');
    check(scheme + ': hay 6 colores', (await page.locator('.sw').count()) === 6);
    const base = await css(page, '--accent');
    await page.getByRole('button', { name: 'Verde', exact: true }).click();
    const verde = await css(page, '--accent');
    check(scheme + ': el verde cambia el acento', verde !== base && /^#/.test(verde), base + ' -> ' + verde);
    check(scheme + ': acento coincide con la muestra', verde.toLowerCase() === (scheme === 'light' ? '#17703a' : '#6fd39a'), verde);
    check(scheme + ': aria-pressed en la elegida', (await page.getByRole('button', { name: 'Verde', exact: true }).getAttribute('aria-pressed')) === 'true');
    await page.getByRole('button', { name: 'Papel' }).click();
    const bg = await css(page, '--bg');
    check(scheme + ': fondo papel', scheme === 'light' ? bg.toLowerCase() === '#f5efe2' : bg.toLowerCase() === '#17140f', bg);
    await page.getByRole('button', { name: 'Negro', exact: true }).click();
    const bg2 = await css(page, '--bg');
    check(scheme + ': negro puro solo en oscuro', scheme === 'dark' ? bg2.toLowerCase() === '#000000' : bg2.toLowerCase() === '#f4f5f7', bg2);
    await page.screenshot({ path: OUT + '/tema-' + scheme + '.png' });
    // persistencia
    await page.goto(URL_ + '?r=' + Math.random()); await page.waitForSelector('.row');
    check(scheme + ': persiste tras recargar', (await css(page, '--accent')).toLowerCase() === verde.toLowerCase());
    // forzar el tema contrario: el acento debe seguir al tema, no a la preferencia del sistema
    await page.getByRole('button', { name: 'Más' }).click();
    await page.getByRole('button', { name: scheme === 'light' ? 'Oscuro' : 'Claro', exact: true }).click();
    const forced = (await css(page, '--accent')).toLowerCase();
    check(scheme + ': tema forzado usa su variante', forced === (scheme === 'light' ? '#6fd39a' : '#17703a'), forced);
    await page.getByRole('button', { name: 'Azul', exact: true }).click();
    check(scheme + ': volver al azul limpia el atributo', (await page.evaluate(() => document.documentElement.hasAttribute('data-accent'))) === false);
    check(scheme + ': sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await ctx.close();
  }
  check('sin errores', errors.length === 0, errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FALLAS' : 'todo ok'); process.exit(fails ? 1 : 0);
})();
