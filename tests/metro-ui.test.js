/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_); await page.waitForSelector('.row');
  await page.locator('.tab', { hasText: 'Metrónomo' }).click();
  await page.waitForSelector('.mt-card');
  check('hay 4 secciones y Metrónomo está marcada', (await page.locator('#tabs .tab').count()) === 4 && (await page.locator('.tab[aria-current="page"]').innerText()).trim() === 'Metrónomo');
  check('100 por defecto, con nombre del tempo', (await page.locator('#mt-bpm').innerText()) === '100' && (await page.locator('#mt-name').innerText()) === 'Moderato');
  check('4 pulsos', (await page.locator('.mt-dot').count()) === 4);
  await page.getByRole('button', { name: 'Subir 1' }).click();
  check('+1', (await page.locator('#mt-bpm').innerText()) === '101');
  // tap tempo a 120
  for (let i = 0; i < 4; i++) { await page.locator('#mt-tap').click(); if (i < 3) await page.waitForTimeout(500); }
  const tapped = +(await page.locator('#mt-bpm').innerText());
  check('marcar el ritmo (~120)', Math.abs(tapped - 120) <= 12, String(tapped));
  // arrancar a 240 y contar pulsos encendidos
  await page.locator('input[type=range]').evaluate((e) => { e.value = '240'; e.dispatchEvent(new Event('input')); });
  await page.evaluate(() => { window.__lit = []; new MutationObserver((ms) => ms.forEach((m) => { if (m.target.classList && m.target.classList.contains('on')) window.__lit.push([...document.querySelectorAll('.mt-dot')].indexOf(m.target)); })).observe(document.querySelector('.mt-beats'), { attributes: true, subtree: true, attributeFilter: ['class'] }); });
  await page.locator('#mt-go').click();
  check('el boton pasa a Detener', (await page.locator('#mt-go').innerText()) === 'Detener');
  await page.waitForTimeout(1600);
  const lit = (await page.evaluate(() => window.__lit)).filter((v, i, a) => i === 0 || v !== a[i - 1]);
  check('se encienden los pulsos en orden 0,1,2,3,0…', lit.length >= 5 && lit.every((v, i) => i === 0 || v === (lit[i - 1] + 1) % 4), JSON.stringify(lit));
  await page.screenshot({ path: OUT + '/metronomo.png' });
  check('sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  // cambiar compas
  await page.getByRole('button', { name: '6/8', exact: true }).click();
  check('6/8 tiene 6 pulsos', (await page.locator('.mt-dot').count()) === 6);
  check('al cambiar el compás se mantiene el bpm', (await page.locator('#mt-bpm').innerText()) === '240');
  // salir detiene
  await page.locator('.tab', { hasText: 'Afinador' }).click();
  await page.waitForTimeout(300);
  await page.locator('.tab', { hasText: 'Metrónomo' }).click();
  await page.waitForSelector('.mt-card');
  check('al salir se detiene', (await page.locator('#mt-go').innerText()) === 'Empezar');
  // persistencia
  await page.goto(URL_ + '?r=' + Math.random()); await page.waitForSelector('.row');
  await page.locator('.tab', { hasText: 'Metrónomo' }).click(); await page.waitForSelector('.mt-card');
  check('persisten bpm y compás', (await page.locator('#mt-bpm').innerText()) === '240' && (await page.locator('.mt-dot').count()) === 6);
  check('sin errores', errors.length === 0, errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FALLAS' : 'todo ok'); process.exit(fails ? 1 : 0);
})();
