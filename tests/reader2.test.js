/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
const LONG = Array.from({ length: 120 }, (_, i) => (i % 8 === 0 ? 'Estrofa ' + (i / 8 + 1) + '\n' : '') + 'Linea de la cancion numero ' + i + ' con algo de letra para leer').join('\n');
async function newCtx(browser, w, h, extra) { return browser.newContext(Object.assign({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }, extra || {})); }
async function openSong(page) { await page.locator('.row').first().click(); await page.waitForSelector('#reader'); }
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const hook = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); };

  // ---------- afinador en celulares angostos ----------
  for (const w of [320, 360, 412]) {
    const ctx = await newCtx(browser, w, 740); const page = await ctx.newPage(); hook(page);
    await page.goto(URL_ + '#afinador'); await page.waitForSelector('.tn-s');
    const ys = await page.locator('.tn-s').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left), Math.round(r.right)]; }));
    check('afinador ' + w + 'px: las 6 cuerdas en una fila', ys.length === 6 && new Set(ys.map((y) => y[0])).size === 1, JSON.stringify(ys));
    check('afinador ' + w + 'px: ninguna se sale', ys.every((y) => y[1] >= 0 && y[2] <= w), JSON.stringify(ys));
    if (w === 320) await page.locator('.tn-card').screenshot({ path: OUT + '/tn-320.png' });
    await ctx.close();
  }

  // ---------- ninguna pantalla se desborda a 320 px ----------
  {
    const ctx = await newCtx(browser, 320, 640); const page = await ctx.newPage(); hook(page);
    await page.goto(URL_); await page.waitForSelector('.row');
    for (const h_ of ['', '#afinador', '#metronomo', '#mas', '#nueva']) {
      await page.goto(URL_ + h_); await page.waitForTimeout(350);
      check('320px ' + (h_ || '#lista') + ': sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), await page.evaluate(() => document.documentElement.scrollWidth));
    }
    await page.goto(URL_); await page.waitForSelector('.row'); await openSong(page);
    await page.getByRole('button', { name: 'Ajustes' }).click(); await page.getByRole('button', { name: 'Metrónomo' }).click();
    check('320px lector con ajustes y metronomo: sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), await page.evaluate(() => document.documentElement.scrollWidth));
    await page.screenshot({ path: OUT + '/lector-320.png' });
    await ctx.close();
  }

  // ---------- migracion y rango de velocidad ----------
  {
    const ctx = await newCtx(browser, 390, 844); const page = await ctx.newPage(); hook(page);
    await page.addInitScript(() => { try { if (!localStorage.getItem('seeded')) { localStorage.setItem('cancionero.prefs', JSON.stringify({ v: 2, speed: 4 })); localStorage.setItem('seeded', '1'); } } catch (e) {} });
    await page.goto(URL_); await page.waitForSelector('.row');
    await page.getByRole('button', { name: 'Nueva canción' }).click();
    await page.fill('#f-title', 'Larga'); await page.fill('#f-body', LONG);
    await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForSelector('#reader');
    await page.getByRole('button', { name: 'Autoscroll' }).click(); await page.waitForSelector('#spd');
    check('rango de velocidad 1 a 24', (await page.locator('#spd').getAttribute('max')) === '24' && (await page.locator('#spd').getAttribute('min')) === '1');
    const mig = +(await page.inputValue('#spd'));
    check('velocidad antigua 4 migra a ~18 (mismo ritmo de antes)', mig === 18, String(mig));
    await page.getByRole('button', { name: 'Pausar' }).click();
    // velocidad 1: casi quieto
    await page.locator('#spd').evaluate((e) => { e.value = '1'; e.dispatchEvent(new Event('input')); });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Autoscroll' }).click();
    await page.waitForTimeout(3000);
    const slow = await page.evaluate(() => scrollY);
    await page.getByRole('button', { name: 'Pausar' }).click();
    await page.locator('#spd').evaluate((e) => { e.value = '24'; e.dispatchEvent(new Event('input')); });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Autoscroll' }).click();
    await page.waitForTimeout(1500);
    const fast = await page.evaluate(() => scrollY);
    await page.getByRole('button', { name: 'Pausar' }).click();
    check('velocidad 1: unos 2 px/s (<= 10 px en 3 s)', slow >= 1 && slow <= 10, String(slow));
    check('velocidad 24: unos 130 px/s (>= 120 px en 1,5 s)', fast >= 120, String(fast));
    await ctx.close();
  }

  // ---------- pantalla completa, metronomo en la letra, columnas ----------
  {
    const ctx = await newCtx(browser, 390, 844); const page = await ctx.newPage(); hook(page);
    await page.goto(URL_); await page.waitForSelector('.row'); await openSong(page);
    // dock a 360 sin desborde
    await page.setViewportSize({ width: 360, height: 740 });
    check('lector 360px: sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.getByRole('button', { name: 'Metrónomo' }).click();
    await page.waitForSelector('.mtrow');
    const gb = page.locator('.mtrow [data-mt="go"]');
    const bb = await gb.boundingBox();
    check('mini: boton de inicio visible, con icono y tamano tocable', bb && bb.width >= 40 && bb.height >= 40 && (await gb.locator('svg').count()) === 1, JSON.stringify(bb));
    check('mini: el boton de inicio tiene nombre accesible', (await gb.getAttribute('aria-label')) === 'Iniciar o detener el metrónomo');
    const iconBefore = await gb.innerHTML();
    check('mini metronomo visible con bpm', (await page.locator('.mtrow .mtv').innerText()) === '100');
    check('lector 360px con metronomo: sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.getByRole('button', { name: 'Subir 1 pulso por minuto' }).click();
    check('mini +1', (await page.locator('.mtrow .mtv').innerText()) === '101');
    await page.locator('.mtrow [data-mt="go"]').click();
    await page.evaluate(() => { window.__on = 0; new MutationObserver(() => { if (document.querySelector('.mtrow .mt-dot.on')) window.__on++; }).observe(document.querySelector('.mtrow'), { attributes: true, subtree: true, attributeFilter: ['class'] }); });
    await page.waitForTimeout(1400);
    check('mini metronomo late (se encienden los puntos)', (await page.evaluate(() => window.__on)) >= 1);
    check('mini: el icono cambia a pausa al iniciar', (await gb.innerHTML()) !== iconBefore);
    check('boton queda presionado', (await page.locator('.mtrow [data-mt="go"]').getAttribute('aria-pressed')) === 'true');
    await page.screenshot({ path: OUT + '/lector-metro.png' });
    // pantalla completa
    await page.getByRole('button', { name: 'Pantalla completa' }).click();
    await page.waitForSelector('.zenbtn:not(.zenplay)');
    const vis = await page.evaluate(() => ['#top', '#dock', '#tabs', '.meta'].map((s) => { const e = document.querySelector(s); return !e || getComputedStyle(e).display === 'none'; }));
    check('pantalla completa: se oculta la interfaz', vis.every(Boolean), JSON.stringify(vis));
    check('pantalla completa: queda el texto y el circulo', (await page.locator('#reader').isVisible()) && (await page.locator('.zenbtn:not(.zenplay)').isVisible()));
    await page.screenshot({ path: OUT + '/lector-zen.png' });
    check('sin scroll horizontal en pantalla completa', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.locator('.zenbtn:not(.zenplay)').click();
    check('salir devuelve la interfaz', await page.locator('#dock').isVisible() && await page.locator('#top').isVisible());
    // Escape
    await page.getByRole('button', { name: 'Pantalla completa' }).click(); await page.waitForSelector('.zenbtn:not(.zenplay)', { state: 'visible' });
    await page.keyboard.press('Escape');
    check('Escape sale de pantalla completa', await page.locator('#top').isVisible());
    // el metronomo se detiene al volver a la biblioteca
    await page.getByLabel('Volver a la biblioteca').click(); await page.waitForSelector('.row');
    await openSong(page);
    check('metronomo detenido al cambiar de pantalla', (await page.locator('.mtrow').count()) === 0);
    await ctx.close();
  }
  {
    // columnas
    const ctx = await newCtx(browser, 844, 390); const page = await ctx.newPage(); hook(page);
    await page.goto(URL_); await page.waitForSelector('.row'); await openSong(page);
    const cc = () => page.evaluate(() => getComputedStyle(document.querySelector('#reader')).columnCount);
    check('horizontal: una columna por defecto', (await cc()) === 'auto');
    await page.getByRole('button', { name: 'Ajustes' }).click();
    await page.getByRole('button', { name: 'Dos (pantalla ancha)' }).click();
    check('horizontal: dos columnas', (await cc()) === '2');
    const fitOk = await page.evaluate(() => { const r = document.querySelector('#reader'); const colW = (r.clientWidth - 32) / 2; return [...r.querySelectorAll('.ln')].every((n) => n.scrollWidth <= colW + 2); });
    check('las lineas entran en cada columna', fitOk);
    check('horizontal: sin scroll horizontal de pagina', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.screenshot({ path: OUT + '/lector-2col.png' });
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250);
    check('vertical: vuelve a una columna', (await cc()) === 'auto');
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(250);
    check('computadora: dos columnas', (await cc()) === '2');
    await ctx.close();
  }

  // ---------- boton Atras en la app Android (Capacitor) ----------
  {
    const ctx = await newCtx(browser, 390, 844); const page = await ctx.newPage(); hook(page);
    await page.addInitScript(() => { window.__exited = 0; window.Capacitor = { isNativePlatform: () => true, Plugins: { App: { addListener(ev, fn) { if (ev === 'backButton') window.__back = fn; return Promise.resolve({ remove() {} }); }, exitApp() { window.__exited++; } } } }; });
    await page.goto(URL_); await page.waitForSelector('.row');
    const back = async () => { await page.evaluate(() => window.__back({ canGoBack: true })); await page.waitForTimeout(450); };
    const hash = () => page.evaluate(() => location.hash);
    check('hay oyente de atras', await page.evaluate(() => typeof window.__back === 'function'));
    await openSong(page);
    await back();
    check('leer -> atras -> biblioteca', (await page.locator('.row').count()) > 0 && (await hash()) === '#lista' || (await page.locator('.row').count()) > 0);
    check('no salio de la app', (await page.evaluate(() => window.__exited)) === 0);
    await openSong(page);
    await page.getByLabel('Pantalla completa').click(); await page.waitForSelector('.zenbtn:not(.zenplay)', { state: 'visible' });
    await back();
    check('atras en pantalla completa: solo sale de pantalla completa', (await page.locator('#reader').isVisible()) && (await page.locator('#top').isVisible()));
    await page.locator('.ibtn[aria-label="Editar canción"]').count();
    await page.locator('.row').count();
    await back(); await page.waitForSelector('.row');
    await page.locator('.tab', { hasText: 'Más' }).click(); await page.waitForSelector('.mas-list, .row');
    await page.getByText('Apariencia').first().waitFor();
    await back();
    check('Más -> atras -> biblioteca', (await page.locator('.tab[aria-current="page"]').innerText()).trim() === 'Biblioteca');
    await page.getByRole('button', { name: 'Nueva canción' }).click(); await page.waitForSelector('#f-body');
    await back();
    check('Nueva canción -> atras -> biblioteca', (await page.locator('.row').count()) > 0 && (await page.locator('#f-body').count()) === 0);
    await back();
    check('en la biblioteca, atras cierra la app', (await page.evaluate(() => window.__exited)) === 1);
    await ctx.close();
  }
  check('sin errores', errors.length === 0, errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FALLAS' : 'todo ok'); process.exit(fails ? 1 : 0);
})();
