/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
const LONG = '{title: Larga}\n' + Array.from({ length: 160 }, (_, i) => '[La]Linea de la cancion numero ' + i + ' con letra para leer').join('\n');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true });
  await ctx.addInitScript((b) => { try { localStorage.setItem('cancionero.v1.songs', JSON.stringify([{ id: 'larga', title: 'Larga', artist: 'X', capo: 0, body: b, updatedAt: 1 }])); localStorage.setItem('cancionero.prefs', JSON.stringify({ speed: 20, sv: 2, v: 2 })); } catch (e) {} }, LONG);
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL_); await page.waitForSelector('.row');
  await page.locator('.row', { hasText: 'Larga' }).first().click(); await page.waitForSelector('#reader');
  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await page.waitForSelector('.zenplay', { state: 'visible' });
  const pos = async () => page.evaluate(() => Math.round(scrollY));
  const label = async () => page.locator('.zenplay').getAttribute('aria-label');
  const box = async (s) => page.locator(s).boundingBox();
  const a = await box('.zenbtn:not(.zenplay)'), b = await box('.zenplay');
  check('el boton de autoscroll queda debajo del de salir, sin tapar', b.y >= a.y + a.height && Math.abs(b.x - a.x) < 2, JSON.stringify([a, b]));
  check('arranca pausado', (await label()) === 'Iniciar autoscroll');
  // 1) iniciar con el boton
  await page.locator('.zenplay').tap(); await page.waitForTimeout(900);
  const p1 = await pos();
  check('el boton inicia el autoscroll y avanza', p1 > 10 && (await label()) === 'Pausar autoscroll', String(p1));
  await page.waitForTimeout(500);
  check('sigue avanzando', (await pos()) > p1);
  // 2) el boton no se frena a si mismo ni con tocar el boton de salir ajeno
  await page.locator('.zenplay').tap(); await page.waitForTimeout(300);
  const p2 = await pos(); await page.waitForTimeout(500);
  check('el boton pausa', (await label()) === 'Iniciar autoscroll' && (await pos()) === p2);
  // 3) doble toque inicia (estaba pausado)
  const tapText = async () => page.touchscreen.tap(200, 400);
  await tapText(); await page.waitForTimeout(80); await tapText(); await page.waitForTimeout(900);
  const p3 = await pos();
  check('doble toque en el texto inicia el autoscroll (estaba pausado)', p3 > p2 + 5 && (await label()) === 'Pausar autoscroll', JSON.stringify([p2, p3]));
  await page.waitForTimeout(500);
  check('y no se detiene solo', (await pos()) > p3);
  // 4) un toque lo pausa
  await tapText(); await page.waitForTimeout(500);
  const p4 = await pos(); await page.waitForTimeout(500);
  check('un toque en el texto pausa', (await pos()) === p4 && (await label()) === 'Iniciar autoscroll');
  // 5) doble toque otra vez reanuda
  await page.waitForTimeout(400);
  await tapText(); await page.waitForTimeout(80); await tapText(); await page.waitForTimeout(900);
  check('doble toque reanuda tras pausar', (await pos()) > p4 + 5);
  // 6) doble toque con el autoscroll en marcha lo deja pausado
  await tapText(); await page.waitForTimeout(80); await tapText(); await page.waitForTimeout(500);
  const p6 = await pos(); await page.waitForTimeout(500);
  check('doble toque con autoscroll en marcha lo deja pausado', (await pos()) === p6 && (await label()) === 'Iniciar autoscroll');
  // 7) salir oculta ambos botones
  await page.locator('.zenbtn:not(.zenplay)').tap(); await page.waitForTimeout(300);
  check('al salir se ocultan los dos botones', !(await page.locator('.zenplay').isVisible()) && !(await page.locator('.zenbtn:not(.zenplay)').isVisible()));
  check('sin errores', errors.length === 0, errors.join('|'));
  await browser.close();
  console.log(fails ? fails + ' fallaron' : 'todo bien'); process.exit(fails ? 1 : 0);
})();
