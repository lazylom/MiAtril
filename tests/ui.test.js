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
function check(name, cond, extra) {
  console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  -> ' + (extra || '')));
  if (!cond) fails++;
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto(URL_);
  await page.waitForSelector('.row');
  const noHScroll = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  check('lista: sin scroll horizontal', await noHScroll());
  check('lista: muestra 3 ejemplos', (await page.locator('.row').count()) === 3);
  await page.screenshot({ path: OUT + '/1-lista-claro.png' });

  // lector
  await page.getByText('Los pollitos dicen').click();
  await page.waitForSelector('#reader .ln');
  check('lector: sin scroll horizontal de pagina', await noHScroll());
  check('lector: suena en La', (await page.locator('.pill').first().innerText()).includes('La'));
  const fs0 = await page.evaluate(() => getComputedStyle(document.querySelector('#reader')).fontSize);
  console.log('     tamano de letra aplicado: ' + fs0);
  await page.screenshot({ path: OUT + '/2-lector-claro.png' });

  // transponer +2 -> Si
  await page.getByLabel('Subir un semitono').click();
  await page.getByLabel('Subir un semitono').click();
  check('tono +2 -> suena en Si', (await page.locator('.pill').first().innerText()).includes('Si'), await page.locator('.pill').first().innerText());
  const firstChord = await page.locator('#reader .ln.chords').first().innerText();
  check('acordes de la intro transpuestos', /Si\s+Re#m\s+Do#m\s+Fa#/.test(firstChord), firstChord);

  // capo: elegir capo 2 -> formas de La (sube 2 desde La = Si, capo 2 => formas La)
  await page.locator('select.capo').selectOption('2');
  const pill2 = await page.locator('.pills').innerText();
  check('capo 2: formas de La', /Formas de\s*La/.test(pill2) && /capo 2/.test(pill2), pill2);
  await page.screenshot({ path: OUT + '/3-capo.png' });

  // notacion inglesa
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('button', { name: 'C D E' }).click();
  const chordsEn = await page.locator('#reader .ln.chords').first().innerText();
  check('notacion inglesa', /A\s+C#m\s+Bm\s+E/.test(chordsEn), chordsEn);
  await page.screenshot({ path: OUT + '/4-ajustes.png' });
  await page.getByRole('button', { name: 'Original' }).click();

  // modo oscuro
  await page.getByRole('button', { name: 'Oscuro' }).click();
  await page.waitForTimeout(100);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  check('tema oscuro aplica fondo oscuro', bg === 'rgb(15, 18, 23)', bg);
  await page.screenshot({ path: OUT + '/5-lector-oscuro.png' });
  await page.getByRole('button', { name: 'Claro' }).click();

  // autoscroll
  await page.getByRole('button', { name: 'Ajustes' }).click(); // cerrar
  const y0 = await page.evaluate(() => window.scrollY);
  await page.getByRole('button', { name: 'Autoscroll' }).click();
  await page.waitForTimeout(900);
  const y1 = await page.evaluate(() => window.scrollY);
  check('autoscroll avanza', y1 > y0, y0 + ' -> ' + y1);
  await page.getByRole('button', { name: 'Pausar' }).click();

  // PDF
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByLabel('Más opciones').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('Exportar a PDF').click()]);
  const pdfPath = OUT + '/export.pdf';
  await dl.saveAs(pdfPath);
  const txt = execFileSync('pdftotext', ['-layout', pdfPath, '-']).toString();
  check('pdf: nombre de archivo', /\.pdf$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  check('pdf: contiene titulo y letra', txt.includes('Los pollitos dicen') && txt.includes('duermen los pollitos'), txt.slice(0, 200));
  check('pdf: acordes transpuestos con capo (formas de La)', /Do#m/.test(txt) && /\bLa\b/.test(txt));
  await page.getByLabel('Más opciones').click();

  // guardar copia de ejemplo y editar
  await page.getByLabel('Más opciones').click();
  await page.getByText('Guardar una copia en mi biblioteca').click();
  await page.waitForTimeout(300);
  await page.getByLabel('Volver a la biblioteca').click();
  await page.waitForSelector('.row');
  check('copia guardada aparece en Mis canciones', (await page.locator('.row').count()) === 4);

  // nueva cancion pegando texto plano
  await page.getByRole('button', { name: 'Nueva canción' }).click();
  await page.fill('#f-title', 'Prueba pegada');
  await page.fill('#f-body', 'Intro: Sol Sim Lam Re\n\nSol          Sim\nHola mundo cruel\nLam          Re\nAdios mundo feliz\n');
  await page.waitForTimeout(400);
  const prevChords = await page.locator('#prev .ln').count();
  check('editor: vista previa dibuja lineas', prevChords >= 3, String(prevChords));
  await page.screenshot({ path: OUT + '/6-editor.png' });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.waitForSelector('#reader .ln');
  check('nueva cancion: suena en Sol', (await page.locator('.pill').first().innerText()).includes('Sol'));

  // persistencia tras recargar
  await page.reload();
  await page.waitForSelector('#reader .ln');
  check('recargar vuelve a la misma cancion', (await page.locator('h1').innerText()) === 'Prueba pegada');
  await page.getByLabel('Volver a la biblioteca').click();
  await page.waitForSelector('.row');
  const titles = await page.locator('.row b').allInnerTexts();
  check('persistencia tras recargar', titles.includes('Prueba pegada'), titles.join(' | '));

  // eliminar con confirmacion en la pagina
  await page.getByText('Prueba pegada').click();
  await page.waitForSelector('#reader .ln');
  await page.getByLabel('Más opciones').click();
  await page.getByText('Eliminar canción').click();
  check('eliminar pide confirmacion', await page.getByText('¿Seguro?').count() === 1);
  await page.getByText('¿Seguro?').click();
  await page.waitForSelector('.row');
  const titles2 = await page.locator('.row b').allInnerTexts();
  check('cancion eliminada', !titles2.includes('Prueba pegada'), titles2.join(' | '));

  // exportar respaldo
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar respaldo' }).click()]);
  await dl2.saveAs(OUT + '/respaldo.json');
  const bk = JSON.parse(fs.readFileSync(OUT + '/respaldo.json', 'utf8'));
  check('respaldo json valido', bk.app === 'cancionero' && Array.isArray(bk.songs) && bk.songs.length >= 1);

  // tablet
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.getByText('Los pollitos dicen').first().click();
  await page.waitForSelector('#reader .ln');
  check('tablet: sin scroll horizontal', await noHScroll());
  await page.screenshot({ path: OUT + '/7-tablet.png' });

  check('sin errores de consola ni excepciones', errors.length === 0, errors.join('\n'));
  await browser.close();
  console.log(fails ? '\n' + fails + ' fallaron' : '\nUI OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
