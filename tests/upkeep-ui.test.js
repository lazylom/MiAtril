/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
const D = 86400000;
const songs = [1, 2, 3, 4].map((i) => ({ id: 's' + i, title: 'Cancion ' + i, artist: 'X', capo: 0, body: '[La]hola', updatedAt: 1 }));
(async () => {
  const browser = await chromium.launch();
  const base = fs.readFileSync(path.resolve(__dirname, '../dist/test.html'), 'utf8');
  const withRepo = path.resolve(__dirname, '../dist/upkeep-repo.html');
  fs.writeFileSync(withRepo, base.replace("APP_REPO = ''", "APP_REPO = 'alguien/mi-atril'"));
  const mk = async (url, prefs, mockFetch) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(([p, ss, mf]) => {
      try { localStorage.setItem('cancionero.v1.songs', JSON.stringify(ss)); if (p) localStorage.setItem('cancionero.prefs', JSON.stringify(p)); } catch (e) {}
      if (mf) window.fetch = (u) => { window.__fetched = String(u); return mf === 'fail' ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true, json: () => Promise.resolve(mf) }); };
    }, [prefs, songs, mockFetch]);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => { console.log('pageerror', e.message); fails++; });
    await page.goto(url); await page.waitForTimeout(600);
    return page;
  };
  const T = 'file://' + path.resolve(__dirname, '../dist/test.html');
  // 1) nunca hubo respaldo
  let page = await mk(T, null);
  const stored = await page.evaluate(() => localStorage.getItem('cancionero.v1.songs'));
  const shown = await page.locator('#backup-note').count();
  if (!stored || !shown) console.log('   (info) songs key stored:', !!stored, 'note:', shown);
  check('aviso si nunca hubo respaldo (con 3+ canciones)', shown === 1);
  await page.locator('#backup-later').click();
  check('"Más tarde" lo oculta y guarda la pausa', (await page.locator('#backup-note').count()) === 0 && (await page.evaluate(() => JSON.parse(localStorage.getItem('cancionero.prefs')).backupSnooze)) > Date.now());
  await page.close();
  // 2) respaldo reciente: no aparece
  page = await mk(T, { lastBackup: Date.now() - 2 * D });
  check('sin aviso con respaldo reciente', (await page.locator('#backup-note').count()) === 0);
  await page.close();
  // 3) respaldo viejo: aparece con dias; exportar lo marca
  page = await mk(T, { lastBackup: Date.now() - 45 * D });
  const txt = await page.locator('#backup-note').innerText().catch(() => '');
  check('aviso con los dias', /45 días/.test(txt), txt);
  const dl = page.waitForEvent('download', { timeout: 3000 }).catch(() => null);
  await page.locator('#backup-now').click(); await dl;
  const lb = await page.evaluate(() => JSON.parse(localStorage.getItem('cancionero.prefs')).lastBackup);
  check('exportar guarda la fecha del respaldo', Date.now() - lb < 5000, String(lb));
  // 4) Acerca de: version; sin repo no hay boton
  await page.locator('[data-tab=mas]').click();
  check('muestra la version', /Versión \d+\.\d+\.\d+/.test(await page.locator('#app-version').innerText()));
  check('sin repo no hay boton de actualizar', (await page.locator('#up-check').count()) === 0);
  await page.close();
  // 5) con repo: nueva / misma / error
  const R = 'file://' + withRepo;
  for (const [name, mock, re] of [['hay nueva', { tag_name: 'v99.0.0', html_url: 'https://github.com/alguien/mi-atril/releases/tag/v99.0.0' }, /versión nueva: v99\.0\.0/], ['ya al día', { tag_name: 'v0.0.1', html_url: 'https://github.com/x/y' }, /última versión/], ['error de red', 'fail', /No se pudo comprobar/]]) {
    page = await mk(R, null, mock);
    await page.locator('[data-tab=mas]').click();
    await page.locator('#up-check').click(); await page.waitForTimeout(300);
    const m = await page.locator('#up-msg').innerText();
    check('actualizaciones: ' + name, re.test(m), m);
    if (name === 'hay nueva') {
      check('consulta la API del repo configurado', /api\.github\.com\/repos\/alguien\/mi-atril\/releases\/latest/.test(await page.evaluate(() => window.__fetched)));
      check('el enlace es https de github', (await page.locator('#up-msg a').getAttribute('href')).startsWith('https://github.com/'));
    }
    check('sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await page.close();
  }
  fs.unlinkSync(withRepo);
  await browser.close();
  console.log(fails ? fails + ' fallaron' : 'todo bien'); process.exit(fails ? 1 : 0);
})();
