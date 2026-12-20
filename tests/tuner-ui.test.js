/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
// Prueba el afinador con el micrófono falso de Chromium: reproduce un archivo WAV con un tono conocido.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
const OUT = process.env.SHOTS || '/tmp/cancionero-shots';
fs.mkdirSync(OUT, { recursive: true });
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };

function wav(file, freq) {
  const sr = 48000, n = sr * 4, buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    let v = 0;
    [1, 0.5, 0.3].forEach((a, h) => { v += a * Math.sin(2 * Math.PI * freq * (h + 1) * i / sr); });
    buf.writeInt16LE(Math.round(v * 0.3 * 32767 / 1.8), 44 + i * 2);
  }
  fs.writeFileSync(file, buf);
}

async function session(freq, fn) {
  const f = path.join(os.tmpdir(), 'tono-' + freq + '.wav');
  wav(f, freq);
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + f] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone'] });
  await ctx.addInitScript(() => {
    window.__streams = [];
    const md = navigator.mediaDevices;
    if (md && md.getUserMedia) {
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = (c) => orig(c).then((s) => { window.__streams.push(s); return s; });
    }
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_);
  await page.waitForSelector('.row');
  await fn(page, errors);
  await b.close();
}
const live = (page) => page.evaluate(() => (window.__streams || []).some((s) => s.getTracks().some((t) => t.readyState === 'live')));
const cap = (page, sel) => page.locator(sel).innerText();

(async () => {
  // ---- navegación + tono exacto (La2 = 110 Hz) ----
  await session(110, async (page, errors) => {
    check('barra de secciones en la biblioteca', (await page.locator('#tabs .tab').count()) === 4 && !(await page.locator('#tabs').isHidden()));
    check('Biblioteca marcada', (await page.locator('.tab[aria-current="page"]').innerText()).trim() === 'Biblioteca');
    await page.locator('.tab', { hasText: 'Más' }).click();
    await page.waitForSelector('text=Acerca de Mi Atril');
    check('sección Más', page.url().endsWith('#mas'));
    await page.locator('.tab', { hasText: 'Afinador' }).click();
    await page.waitForSelector('.tuner');
    check('ruta #afinador', page.url().endsWith('#afinador'));
    check('sin permiso aún: micrófono apagado', !(await live(page)));
    check('6 cuerdas de guitarra', (await page.locator('.tn-s').count()) === 6);
    check('nombres de cuerdas en hispano', /Mi\s*2/.test((await page.locator('.tn-s').first().innerText()).replace(/\n/g, '')));
    await page.getByRole('button', { name: 'Empezar a escuchar' }).click();
    await page.waitForFunction(() => /Afinada/.test(document.querySelector('.tn-state').textContent), null, { timeout: 8000 }).catch(() => {});
    const st = await cap(page, '.tn-state');
    check('110 Hz con La4=440: afinada', /Afinada/.test(st), st);
    check('nota grande La2', (await page.locator('.tn-name').innerText()).replace(/\s/g, '') === 'La2', await page.locator('.tn-name').innerText());
    check('contenedor en estado ok', await page.locator('.tuner.ok').count() === 1);
    check('micrófono activo', await live(page));
    await page.waitForFunction(() => document.querySelector('.tn-s.done'), null, { timeout: 4000 }).catch(() => {});
    check('la cuerda queda marcada como afinada', (await page.locator('.tn-s.done').count()) === 1);
    check('hay texto además del color', /Afinada/.test(await cap(page, '.tn-state')));
    const rot = await page.evaluate(() => document.getElementById('tn-needle').style.transform);
    check('aguja en el centro', /rotate\((-?0(\.\d+)?|-0\.\d+)deg\)/.test(rot), rot);
    await page.screenshot({ path: OUT + '/p2-afinador.png' });
    // referencia 442: 110 Hz queda ~7.8 cents baja
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Subir la referencia 1 Hz' }).click();
    await page.waitForFunction(() => /Baja/.test(document.querySelector('.tn-state').textContent), null, { timeout: 5000 }).catch(() => {});
    check('referencia 442: baja', /Baja/.test(await cap(page, '.tn-state')), await cap(page, '.tn-state'));
    check('muestra los cents', /−[5-9] cents/.test(await cap(page, '.tn-meta')), await cap(page, '.tn-meta'));
    check('la referencia se muestra', /442/.test(await cap(page, '.tn-a4 .val')));
    // preset 432
    await page.locator('.tn-set .seg-b', { hasText: '432' }).click();
    await page.waitForFunction(() => /Alta/.test(document.querySelector('.tn-state').textContent), null, { timeout: 5000 }).catch(() => {});
    check('referencia 432: alta (110 Hz queda arriba)', /Alta/.test(await cap(page, '.tn-state')), await cap(page, '.tn-state'));
    // notación inglesa
    await page.locator('.tn-set .seg-b', { hasText: 'C D E' }).click();
    await page.waitForTimeout(400);
    check('notación inglesa', (await page.locator('.tn-name').innerText()).replace(/\s/g, '') === 'A2', await page.locator('.tn-name').innerText());
    check('cuerdas en inglés', /6ª\s*E\s*2/.test((await page.locator('.tn-s').first().innerText()).replace(/\n/g, ' ')));
    const geo = await page.locator('.tn-s').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.replace(/\n/g, ' '), x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right) }; }).sort((a, b) => a.x - b.x));
    check('cuerdas: las 6 en una sola fila', geo.length === 6 && new Set(geo.map((g) => g.y)).size === 1, JSON.stringify(geo));
    check('cuerdas: orden visual 1ª a 6ª', geo.map((g) => g.t[0]).join('') === '123456', geo.map((g) => g.t).join(' | '));
    check('cuerdas: ninguna se corta', geo.every((g) => g.x >= 0 && g.r <= 390), JSON.stringify(geo));
    check('referencia y notación persisten', await page.evaluate(() => { const t = JSON.parse(localStorage.getItem('cancionero.tuner')); return t.a4 === 432 && t.notation === 'en'; }));
    check('sin scroll horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    // la aguja no tiene transición con "reducir movimiento"
    await page.emulateMedia({ reducedMotion: 'reduce' });
    check('reducir movimiento: sin transición de aguja', await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('tn-needle')).transitionDuration.split(',')[0]) === 0));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // al salir se apaga el micrófono
    await page.locator('.tab', { hasText: 'Biblioteca' }).click();
    await page.waitForSelector('.row');
    await page.waitForTimeout(300);
    check('al salir del afinador se apaga el micrófono', !(await live(page)));
    await page.locator('.row').last().click();
    await page.waitForSelector('#reader .ln');
    check('la barra se oculta en el lector', await page.locator('#tabs').isHidden());
    check('sin errores de consola', errors.length === 0, errors.join(' | '));
  });

  // ---- desafinada: 111.5 Hz = La2 + ~23 cents ----
  await session(111.5, async (page) => {
    await page.goto(URL_ + '#afinador');
    await page.waitForSelector('.tuner');
    await page.getByRole('button', { name: 'Empezar a escuchar' }).click();
    await page.waitForFunction(() => /Alta/.test(document.querySelector('.tn-state').textContent), null, { timeout: 8000 }).catch(() => {});
    const m = await cap(page, '.tn-meta');
    const c = /\+(\d+) cents/.exec(m);
    check('111.5 Hz: alta, unos +23 cents', c && Math.abs(+c[1] - 23) <= 2, m);
    check('indica qué hacer', /aflojá/.test(await cap(page, '.tn-state')));
    check('no marca la cuerda como afinada', (await page.locator('.tn-s.done').count()) === 0);
    check('la cuerda detectada se resalta', (await page.locator('.tn-s.hit').count()) === 1);
    // modo una cuerda: fijar Re3 → 111.5 Hz queda muy bajo
    await page.locator('.tn-s').nth(2).click();
    await page.waitForFunction(() => /Baja/.test(document.querySelector('.tn-state').textContent), null, { timeout: 5000 }).catch(() => {});
    check('modo una cuerda: objetivo Re3', (await page.locator('.tn-name').innerText()).replace(/\s/g, '') === 'Re3', await page.locator('.tn-name').innerText());
    check('aguja al tope', /rotate\(-55deg\)/.test(await page.evaluate(() => document.getElementById('tn-needle').style.transform)));
  });

  // ---- bajo: Mi1 = 41.2 Hz ----
  await session(41.2, async (page) => {
    await page.goto(URL_ + '#afinador');
    await page.waitForSelector('.tuner');
    await page.selectOption('select[aria-label="Afinación"]', 'bass');
    await page.waitForSelector('.tn-s');
    check('bajo: 4 cuerdas', (await page.locator('.tn-s').count()) === 4);
    await page.getByRole('button', { name: 'Empezar a escuchar' }).click();
    await page.waitForFunction(() => /Mi1/.test(document.querySelector('.tn-name').textContent), null, { timeout: 8000 }).catch(() => {});
    check('bajo: detecta Mi1', (await page.locator('.tn-name').innerText()).replace(/\s/g, '') === 'Mi1', await page.locator('.tn-name').innerText());
    await page.waitForFunction(() => /Afinada/.test(document.querySelector('.tn-state').textContent), null, { timeout: 6000 }).catch(() => {});
    check('bajo: afinado', /Afinada/.test(await cap(page, '.tn-state')), await cap(page, '.tn-state') + ' ' + await cap(page, '.tn-meta'));
  });
  process.exit(fails ? 1 : 0);
})();
