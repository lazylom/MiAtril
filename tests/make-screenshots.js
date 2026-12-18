'use strict';
// SPDX-License-Identifier: GPL-3.0-or-later
// Genera las capturas del README con las canciones de ejemplo. Uso: python3 build.py && node tests/make-screenshots.js
const { chromium } = require('playwright');
const path = require('node:path');
const OUT = path.resolve(__dirname, '../screenshots');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
(async () => {
  const b = await chromium.launch();
  const mk = async (scheme) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme });
    const page = await ctx.newPage();
    await page.goto(URL_);
    await page.waitForSelector('.row');
    return page;
  };
  let page = await mk('light');
  await page.screenshot({ path: OUT + '/biblioteca.png' });
  await page.getByText('Los pollitos dicen').click();
  await page.waitForSelector('#reader .ln');
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/lector.png' });
  await page.locator('#reader [data-chord]').first().click();
  await page.waitForSelector('.sheet-p');
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/digitacion.png' });
  await page.context().close();
  page = await mk('dark');
  await page.getByText('Los pollitos dicen').click();
  await page.waitForSelector('#reader .ln');
  await page.getByRole('button', { name: 'Autoscroll' }).click();
  await page.waitForTimeout(900);
  await page.screenshot({ path: OUT + '/lector-oscuro.png' });
  await b.close();
  console.log('ok');
})();
