/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }
async function addSong(page, title) {
  await page.getByRole('button', { name: 'Nueva canción' }).click(); await page.waitForSelector('#f-body');
  await page.fill('#f-title', title); await page.fill('#f-body', '[Do]Hola ' + title + ' [Sol]mundo\n[Fa]segunda linea');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForSelector('#reader');
  await page.getByLabel('Volver a la biblioteca').click(); await page.waitForSelector('.row');
}
const order = (page) => page.locator('.setrow .row b').allInnerTexts();
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_); await page.waitForSelector('.row');
  for (const t of ['Alfa', 'Beta', 'Gamma']) await addSong(page, t);

  await page.locator('.tab', { hasText: 'Más' }).click(); await page.waitForSelector('#mas-sets');
  check('Más: hay entrada a Repertorios', /Listas de canciones/.test(await page.locator('#mas-sets').innerText()));
  await page.locator('#mas-sets').click(); await page.waitForSelector('#set-new');
  check('lista vacia con mensaje', /Todavía no tenés repertorios/.test(await page.locator('main').innerText()));
  await page.fill('#set-new', 'Fogón del sábado'); await page.getByRole('button', { name: 'Crear' }).click();
  await page.waitForSelector('#set-q');
  check('al crear abre el detalle con la lista para agregar', (await page.locator('.ttl').innerText()) === 'Fogón del sábado' && (await page.locator('[data-add]').count()) >= 3);
  await page.locator('[data-add]', { hasText: 'Gamma' }).click();
  await page.locator('[data-add]', { hasText: 'Alfa' }).click();
  await page.locator('[data-add]', { hasText: 'Beta' }).click();
  check('orden de agregado', (await order(page)).join(',') === 'Gamma,Alfa,Beta', (await order(page)).join(','));
  check('las agregadas salen de la lista de opciones', (await page.locator('[data-add]', { hasText: 'Gamma' }).count()) === 0);
  await page.fill('#set-q', 'arroz'); 
  check('el buscador filtra', (await page.locator('[data-add]').count()) >= 1 && (await page.locator('[data-add]', { hasText: 'Alfa' }).count()) === 0);
  await page.getByRole('button', { name: 'Cerrar la lista' }).click();
  await page.getByRole('button', { name: 'Subir Beta' }).click();
  check('subir una cancion', (await order(page)).join(',') === 'Gamma,Beta,Alfa', (await order(page)).join(','));
  await page.getByRole('button', { name: 'Bajar Gamma' }).click();
  check('bajar una cancion', (await order(page)).join(',') === 'Beta,Gamma,Alfa');
  check('la primera no se puede subir y la ultima no bajar', (await page.getByRole('button', { name: 'Subir Beta' }).isDisabled()) && (await page.getByRole('button', { name: 'Bajar Alfa' }).isDisabled()));
  check('sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.waitForTimeout(800); await page.screenshot({ path: OUT + '/repertorio.png' });

  // tocar
  await page.locator('#set-play').click(); await page.waitForSelector('.setbar');
  check('barra del repertorio: nombre y posicion', /Fogón del sábado/.test(await page.locator('.setbar').innerText()) && /Canción 1 de 3/.test(await page.locator('.setbar').innerText()));
  check('en la primera, Anterior deshabilitado', await page.getByRole('button', { name: 'Canción anterior' }).isDisabled());
  check('lee la primera (Beta)', (await page.locator('.meta h1').innerText()) === 'Beta');
  await page.waitForTimeout(800); await page.screenshot({ path: OUT + '/repertorio-lector.png' });
  await page.locator('#next-song').click(); await page.waitForFunction(() => document.querySelector('.meta h1') && document.querySelector('.meta h1').textContent === 'Gamma');
  check('Siguiente avanza a Gamma, 2 de 3', /Canción 2 de 3/.test(await page.locator('.setbar').innerText()));
  await page.getByRole('button', { name: 'Canción siguiente' }).click(); await page.waitForFunction(() => document.querySelector('.meta h1').textContent === 'Alfa');
  check('en la ultima no hay Siguiente y dice Fin', (await page.getByRole('button', { name: 'Canción siguiente' }).isDisabled()) && /Fin del repertorio/.test(await page.locator('main').innerText()));
  await page.getByRole('button', { name: 'Canción anterior' }).click(); await page.waitForFunction(() => document.querySelector('.meta h1').textContent === 'Gamma');
  check('Anterior vuelve', true);
  // pantalla completa oculta la barra
  await page.getByRole('button', { name: 'Pantalla completa' }).click(); await page.waitForSelector('.zenbtn', { state: 'visible' });
  check('pantalla completa oculta la barra del repertorio', !(await page.locator('.setbar').isVisible()));
  await page.locator('.zenbtn:not(.zenplay)').click();
  // volver desde el lector lleva al repertorio
  await page.getByLabel('Volver al repertorio').click(); await page.waitForSelector('#set-play');
  check('Volver desde la cancion lleva al repertorio', (await page.locator('.ttl').innerText()) === 'Fogón del sábado');

  // menu de la cancion: alternar
  await page.getByRole('button', { name: 'Volver a Repertorios' }).click(); await page.getByRole('button', { name: 'Volver a Más' }).click();
  await page.locator('.tab', { hasText: 'Biblioteca' }).click(); await page.waitForSelector('.row');
  await page.locator('.row', { hasText: 'Beta' }).click(); await page.waitForSelector('#reader');
  check('abrir desde la biblioteca no muestra la barra', (await page.locator('.setbar').count()) === 0);
  await page.getByLabel('Más opciones').click();
  const tog = page.locator('[data-set]').first();
  check('menu: Beta figura En el repertorio', /✓ En Fogón/.test(await tog.innerText()));
  await tog.click();
  check('menu: se puede quitar', /Agregar a Fogón/.test(await page.locator('[data-set]').first().innerText()));
  await page.locator('[data-set]').first().click();
  check('menu: se puede volver a agregar (queda al final)', /✓ En Fogón/.test(await page.locator('[data-set]').first().innerText()));

  // persistencia y respaldo
  await page.goto(URL_ + '?r=' + Math.random() + '#repertorios'); await page.waitForSelector('[data-set]');
  check('persiste tras recargar', /3 canciones/.test(await page.locator('[data-set]').first().innerText()));
  await page.locator('.tab', { hasText: 'Biblioteca' }).count();
  await page.goto(URL_ + '?r=' + Math.random()); await page.waitForSelector('.row');
  await page.getByText('Exportar respaldo').click().catch(() => {});
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }).catch(() => null), page.getByRole('button', { name: /Exportar/ }).first().click().catch(() => {})]);
  if (dl) {
    const f = OUT + '/respaldo.json'; await dl.saveAs(f);
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    check('el respaldo incluye los repertorios', Array.isArray(j.sets) && j.sets.length === 1 && j.sets[0].ids.length === 3, JSON.stringify(j.sets));
    // importar en un navegador limpio
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } }); const p2 = await ctx2.newPage();
    await p2.goto(URL_); await p2.waitForSelector('.row');
    await p2.locator('#file').setInputFiles(f); await p2.waitForTimeout(600);
    await p2.goto(URL_ + '?r=' + Math.random() + '#repertorios'); await p2.waitForSelector('[data-set]');
    check('importar trae el repertorio', /Fogón del sábado/.test(await p2.locator('[data-set]').first().innerText()));
    await p2.locator('[data-set]').first().click(); await p2.waitForSelector('.setrow');
    check('importar conserva el orden y las canciones', (await order(p2)).join(',') === 'Gamma,Alfa,Beta', (await order(p2)).join(','));
    await ctx2.close();
  } else check('descarga del respaldo', false, 'no hubo descarga');

  // borrar cancion de la biblioteca la saca del repertorio; eliminar repertorio
  await page.goto(URL_ + '?r=' + Math.random() + '#repertorios'); await page.waitForSelector('[data-set]');
  await page.locator('[data-set]').first().click(); await page.waitForSelector('.setrow');
  await page.getByRole('button', { name: 'Quitar Gamma del repertorio' }).click();
  check('quitar de la lista', (await order(page)).join(',') === 'Alfa,Beta', (await order(page)).join(','));
  await page.getByRole('button', { name: 'Eliminar repertorio' }).click();
  check('eliminar pide confirmar', /Seguro/.test(await page.getByRole('button', { name: /Seguro/ }).innerText()));
  await page.getByRole('button', { name: /Seguro/ }).click(); await page.waitForSelector('#set-new');
  check('eliminado: vuelve a la lista vacia', /Todavía no tenés repertorios/.test(await page.locator('main').innerText()));
  check('las canciones siguen en la biblioteca', await (async () => { await page.goto(URL_); await page.waitForSelector('.row'); return (await page.locator('.row', { hasText: 'Alfa' }).count()) === 1; })());

  // 320 px
  const c3 = await browser.newContext({ viewport: { width: 320, height: 640 } }); const p3 = await c3.newPage();
  await p3.goto(URL_ + '#repertorios'); await p3.waitForSelector('#set-new');
  await p3.fill('#set-new', 'Un repertorio con un nombre bastante largo para probar el ancho'); await p3.getByRole('button', { name: 'Crear' }).click(); await p3.waitForSelector('#set-q');
  check('320px: sin scroll horizontal en el detalle', await p3.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), await p3.evaluate(() => document.documentElement.scrollWidth));
  await p3.screenshot({ path: OUT + '/repertorio-320.png' });
  await c3.close();
  check('sin errores', errors.length === 0, errors.join('|'));
  await browser.close(); console.log(fails ? fails + ' FALLAS' : 'todo ok'); process.exit(fails ? 1 : 0);
})();
