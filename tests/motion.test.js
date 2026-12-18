/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
// Movimiento: transiciones entre pantallas, hoja de acordes (resorte, arrastre), entradas escalonadas y "reducir movimiento".
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };

const COUNT = `window.__vt = { n: 0, dirs: [] };
  (function () { const o = document.startViewTransition && document.startViewTransition.bind(document);
    if (o) document.startViewTransition = function (cb) { window.__vt.n++; window.__vt.dirs.push(document.documentElement.dataset.nav); return o(cb); }; })();`;

async function open(b, opts) {
  const ctx = await b.newContext(Object.assign({ viewport: { width: 390, height: 844 } }, opts || {}));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(COUNT);
  await page.goto(URL_);
  await page.waitForSelector('.row');
  return { ctx, page, errors };
}

(async () => {
  const b = await chromium.launch();

  // ---------- con movimiento ----------
  let { ctx, page, errors } = await open(b);
  check('la API de transiciones existe', await page.evaluate(() => typeof document.startViewTransition === 'function'));
  check('filas de la biblioteca con entrada escalonada', (await page.locator('.list .row.in').count()) >= 3);
  check('la entrada de filas usa la animacion rise', await page.evaluate(() => getComputedStyle(document.querySelector('.list .row.in')).animationName === 'rise'));

  await page.locator('.row').last().click();
  await page.waitForTimeout(110);
  await page.screenshot({ path: OUT + '/m-transicion.png' });
  await page.waitForSelector('#reader .ln');
  await page.waitForFunction(() => !document.documentElement.dataset.nav);
  let vt = await page.evaluate(() => window.__vt);
  check('abrir una cancion usa transicion hacia adelante', vt.n === 1 && vt.dirs[0] === 'forward', JSON.stringify(vt));
  check('no quedan nombres de transicion puestos', await page.evaluate(() => !document.querySelector('[style*="view-transition-name"]')));
  check('las tarjetas de acordes entran con resorte', (await page.locator('.strip .cd.in').count()) >= 3);
  check('foco recuperado en el contenido', await page.evaluate(() => document.activeElement && document.activeElement.id === 'main'));

  // cambiar el tono NO dispara transicion de pantalla ni repite las entradas
  await page.getByRole('button', { name: 'Subir un semitono' }).click();
  await page.waitForTimeout(60);
  vt = await page.evaluate(() => window.__vt);
  check('cambiar el tono no hace transicion', vt.n === 1, vt.n);
  check('cambiar el tono no repite la entrada de tarjetas', (await page.locator('.strip .cd.in').count()) === 0);
  check('el valor del tono rebota', (await page.locator('.tone .val b.bump').count()) === 1);

  // autoscroll: la fila de velocidad entra una sola vez
  await page.getByRole('button', { name: 'Autoscroll' }).click();
  await page.waitForSelector('#spd');
  check('fila de velocidad con entrada', (await page.locator('.spdrow.in').count()) === 1);
  await page.getByRole('button', { name: 'Más rápido' }).click();
  check('ajustar velocidad no repite la entrada', (await page.locator('.spdrow.in').count()) === 1);
  await page.getByRole('button', { name: 'Pausar' }).click();

  // hoja de acordes
  await page.locator('#reader [data-chord]').first().click();
  await page.waitForSelector('.sheet-p');
  const anim = await page.evaluate(() => document.querySelector('.sheet-p').getAnimations().map((a) => a.animationName));
  check('la hoja entra con animacion', anim.includes('sheet-in'), JSON.stringify(anim));
  await page.waitForTimeout(650);
  await page.screenshot({ path: OUT + '/m-hoja.png' });
  await page.evaluate(() => { window.__p = document.querySelector('.sheet-p'); });
  await page.getByRole('button', { name: 'Digitación siguiente' }).click();
  check('cambiar de digitacion mantiene la hoja (sin repetir la entrada)', await page.evaluate(() => window.__p === document.querySelector('.sheet-p') && !document.querySelector('.sheet.open')));
  check('el dibujo nuevo entra deslizando', (await page.locator('.dgw.swap-r').count()) === 1);

  // arrastre corto: vuelve
  const grip = await page.locator('.sheet-grip-w').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 10);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + 40, { steps: 4 });
  const tr = await page.evaluate(() => document.querySelector('.sheet-p').style.translate);
  check('el arrastre mueve la hoja', /^0(px)? 3\d(\.\d+)?px$/.test(tr) || /px/.test(tr), tr);
  await page.mouse.up();
  await page.waitForTimeout(650);
  check('arrastre corto: la hoja vuelve y sigue abierta', (await page.locator('.sheet-p').count()) === 1 && (await page.evaluate(() => document.querySelector('.sheet-p').style.translate)) === '');
  // arrastre largo: cierra
  const g2 = await page.locator('.sheet-grip-w').boundingBox();
  await page.mouse.move(g2.x + g2.width / 2, g2.y + 10);
  await page.mouse.down();
  await page.mouse.move(g2.x + g2.width / 2, g2.y + 200, { steps: 8 });
  await page.mouse.up();
  await page.waitForSelector('.sheet-p', { state: 'detached' });
  check('arrastre largo: cierra la hoja', true);

  // volver
  await page.getByLabel('Volver a la biblioteca').click();
  await page.waitForSelector('.row');
  await page.waitForFunction(() => !document.documentElement.dataset.nav);
  vt = await page.evaluate(() => window.__vt);
  check('volver usa transicion hacia atras', vt.dirs[vt.dirs.length - 1] === 'back', JSON.stringify(vt));
  check('sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  check('sin errores de consola', errors.length === 0, errors.join('|'));
  await ctx.close();

  // ---------- reducir movimiento ----------
  ({ ctx, page, errors } = await open(b, { reducedMotion: 'reduce' }));
  await page.locator('.row').last().click();
  await page.waitForSelector('#reader .ln');
  vt = await page.evaluate(() => window.__vt);
  check('reducir movimiento: sin transiciones de pantalla', vt.n === 0, vt.n);
  check('reducir movimiento: sin animaciones de entrada', await page.evaluate(() => [...document.querySelectorAll('.strip .cd')].every((e) => e.getAnimations().length === 0)));
  await page.locator('#reader [data-chord]').first().click();
  await page.waitForSelector('.sheet-p');
  check('reducir movimiento: la hoja aparece sin animar', (await page.evaluate(() => document.querySelector('.sheet-p').getAnimations().length)) === 0);
  await page.keyboard.press('Escape');
  check('reducir movimiento: la hoja cierra al instante', (await page.locator('.sheet-p').count()) === 0);
  await page.getByLabel('Volver a la biblioteca').click();
  await page.waitForSelector('.row');
  check('reducir movimiento: sin errores', errors.length === 0, errors.join('|'));
  await ctx.close();

  await b.close();
  console.log(fails ? 'FALLOS ' + fails : 'MOTION OK');
  process.exit(fails ? 1 : 0);
})();
