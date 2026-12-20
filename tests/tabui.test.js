/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
function check(n, c, x) { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; }

const PASTED = [
  'Intro', '',
  'e|-----0-----0---|', 'B|---1-----1-----|', 'G|-0-----0-------|', 'D|---------------|', 'A|---------------|', 'E|---------------|',
  '', 'Hola mundo'
].join('\n');

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_);
  await page.waitForSelector('.row');
  const noH = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

  await page.getByRole('button', { name: 'Nueva canción' }).click();
  await page.fill('#f-title', 'Prueba tab');
  await page.fill('#f-body', PASTED);
  await page.evaluate(() => { const t = document.querySelector('#f-body'); t.focus(); t.setSelectionRange(0, 0); t.dispatchEvent(new Event('keyup')); });
  check('boton: Agregar tablatura fuera de la tab', (await page.locator('#tab-open').innerText()).includes('Agregar'));
  // cursor sobre la tab
  await page.evaluate(() => { const t = document.querySelector('#f-body'); const i = t.value.indexOf('G|'); t.focus(); t.setSelectionRange(i + 3, i + 3); t.dispatchEvent(new Event('keyup')); });
  check('boton: Editar tablatura dentro de la tab', (await page.locator('#tab-open').innerText()).includes('Editar'));
  await page.locator('#tab-open').click();
  await page.waitForSelector('.tabed');
  check('editor: panel abierto con grilla', (await page.locator('.tabed .tbc').count()) >= 6);
  check('editor: sin scroll horizontal de pagina', await noH());
  const prev = await page.locator('pre.tb-out').innerText();
  check('editor: vista previa trae las 6 cuerdas', prev.split('\n').length === 6 && /^e\|/.test(prev), prev);
  // editar: casilla cuerda 0, col 0 -> 3
  await page.locator('.tbc[data-r="0"][data-c="0"]').click();
  await page.getByRole('button', { name: 'Traste 3', exact: true }).click();
  const prev2 = await page.locator('pre.tb-out').innerText();
  check('editor: teclado numerico escribe el traste', /^e\|3/.test(prev2) || /^e\|-*3/.test(prev2), prev2);
  await page.screenshot({ path: OUT + '/tab-editor.png' });
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  const body = await page.inputValue('#f-body');
  check('editar: reemplaza en su lugar', body.includes('Hola mundo') && body.startsWith('Intro') && /e\|.*3/.test(body), body);
  check('editar: no duplica la tab', (body.match(/^e\|/gm) || []).length === 1, body);

  // Agregar una nueva al final
  await page.evaluate(() => { const t = document.querySelector('#f-body'); t.value += '\n\nOtra parte\n'; t.dispatchEvent(new Event('input')); t.focus(); t.setSelectionRange(t.value.length, t.value.length); t.dispatchEvent(new Event('keyup')); });
  check('boton vuelve a Agregar', (await page.locator('#tab-open').innerText()).includes('Agregar'));
  await page.locator('#tab-open').click();
  await page.waitForSelector('.tabed');
  await page.locator('.tbc[data-r="1"][data-c="0"]').click();
  await page.getByRole('button', { name: 'Traste 5', exact: true }).click();
  await page.getByRole('button', { name: 'Insertar en la canción' }).click();
  const body2 = await page.inputValue('#f-body');
  check('agregar: queda una segunda tab', (body2.match(/^e\|/gm) || []).length === 2, body2);

  // guardar y leer
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.waitForSelector('#reader');
  check('lector: renderiza 2 tabs', (await page.locator('pre.tabtxt').count()) === 2);
  check('lector: sin scroll horizontal de pagina', await noH());
  const tabTxt = await page.locator('pre.tabtxt').first().innerText();
  check('lector: tab alineada con 6 filas', tabTxt.split('\n').length >= 6, tabTxt);
  check('lector: sin marcadores crudos', !(await page.locator('#reader').innerText()).includes('start_of_tab'));
  await page.screenshot({ path: OUT + '/tab-reader.png' });

  // transponer no toca la tab
  await page.getByRole('button', { name: 'Subir un semitono' }).click();
  const after = await page.locator('pre.tabtxt').first().innerText();
  check('transponer: la tab queda igual', after === tabTxt);

  // PDF
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByLabel('Más opciones').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('Exportar a PDF').click()]);
  const p = OUT + '/tab.pdf'; await dl.saveAs(p);
  const txt = execFileSync('pdftotext', ['-layout', p, '-']).toString();
  check('pdf: contiene la tab', /e\|/.test(txt) && txt.includes('Hola mundo'), txt.slice(0, 300));

  // reabrir editor desde la cancion guardada: texto plano sin marcadores
  await page.getByLabel('Editar canción').click();
  await page.waitForSelector('#f-body');
  const ed = await page.inputValue('#f-body').catch(() => '');
  check('editor: texto sin marcadores', ed && !ed.includes('start_of_tab') && /e\|/.test(ed), ed.slice(0, 100));

  check('sin errores de consola', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(fails ? fails + ' FALLAS' : 'todo ok');
  process.exit(fails ? 1 : 0);
})();
