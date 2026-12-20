/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
const TAB = 'e|-----0-----0---|\\nB|---1-----1-----|\\nG|-0-----0-------|\\nD|---------------|\\nA|---------------|\\nE|---------------|';
const MOCK = (mode, web) => `
  window.__calls = [];
  window.claude = { use: async (n) => {
    if (n !== 'sample') return null;
    const f = async () => { throw {code:'invalid_request'}; };
    f.limits = async () => ({ maxPromptBytes: 262144, ${web ? 'webSearch: true,' : ''} images: { maxCount: 3, maxInputBytes: 20e6, mediaTypes: ['image/png'] } });
    f.json = (prompt, o) => new Promise((res, rej) => {
      window.__calls.push({ prompt, web: !!o.webSearch });
      if ('${mode}' === 'err') return setTimeout(() => rej({code:'rate_limited'}), 60);
      if ('${mode}' === 'none') return setTimeout(() => res({identified:true,title:'X',artist:'Y',part:'',tuning:'',capo:0,confidence:'baja',tab:'',sources:[],warnings:['No encontre una tab confiable']}), 60);
      if ('${mode}' === 'junk') return setTimeout(() => res({identified:true,title:'X',artist:'Y',part:'Riff',tab:'esto no es una tab\\nsolo texto',sources:[],warnings:[]}), 60);
      setTimeout(() => res({identified:true,title:'Cancion Rara',artist:'Grupo X',part:'Intro',tuning:'estándar',capo:0,confidence:'media',tab:'${TAB}',
        sources:[{title:'Tab ok',url:'https://example.com/t'},{title:'Mala',url:'javascript:alert(1)'}],warnings:['Ritmo aproximado']}), 60);
    });
    return f;
  } };`;
(async () => {
  const b = await chromium.launch();
  for (const [mode, web] of [['ok', true], ['ok', false], ['err', true], ['none', true], ['junk', true]]) {
    const tag = mode + (web ? '+web' : '');
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => { errors.push(e.message); console.log('PAGEERR', e.message); });
    await page.addInitScript(MOCK(mode, web));
    await page.goto(URL_); await page.waitForSelector('.row');
    await page.getByRole('button', { name: 'Nueva canción' }).click(); await page.waitForSelector('#f-body');
    await page.getByRole('button', { name: 'Buscar tablatura con IA' }).click();
    check(tag + ': sin pista avisa', /título y el artista/.test(await page.locator('.aipanel').innerText()));
    check(tag + ': sin pista no llama a la IA', (await page.evaluate(() => window.__calls.length)) === 0);
    await page.fill('#f-title', 'Cancion Rara'); await page.fill('#f-artist', 'Grupo X'); await page.fill('#f-body', 'Hola mundo');
    await page.getByRole('button', { name: 'Buscar tablatura con IA' }).click();
    await page.waitForFunction(() => window.__calls.length === 1);
    const call = await page.evaluate(() => window.__calls[0]);
    check(tag + ': webSearch ' + (web ? 'pedido' : 'no pedido'), call.web === web);
    check(tag + ': prompt con la pista y reglas', /Cancion Rara - Grupo X/.test(call.prompt) && /No inventes/.test(call.prompt) && /60 columnas/.test(call.prompt));
    await page.waitForFunction(() => { const p = document.querySelector('.aipanel'); return p && !p.hidden && !/Buscando|Pensando/.test(p.innerText); });
    const txt = await page.locator('.aipanel').innerText();
    if (mode === 'ok') {
      check(tag + ': muestra la tab y la confianza', /e\|-----0/.test(txt) && /media/.test(txt) && /propuesta/.test(txt));
      check(tag + ': solo fuentes https', (await page.locator('.aipanel a').count()) === 1);
      check(tag + ': no toca la letra antes de confirmar', (await page.inputValue('#f-body')) === 'Hola mundo');
      if (!web) check(tag + ': avisa que no hubo busqueda web', /Sin búsqueda web/.test(txt));
      await page.getByRole('button', { name: 'Agregar a la canción' }).click();
      const body = await page.inputValue('#f-body');
      check(tag + ': agrega la tab al final con su titulo', /^Hola mundo\n\nIntro\ne\|/.test(body), body);
      check(tag + ': la vista previa la dibuja como tablatura', (await page.locator('#prev pre.tabtxt').count()) === 1);
      await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await page.waitForSelector('#reader');
      check(tag + ': al guardar se lee como tablatura', (await page.locator('#reader pre.tabtxt').count()) === 1);
    } else if (mode === 'err') {
      check(tag + ': error de cupo claro', /cupo/.test(txt), txt);
    } else {
      check(tag + ': no inventa una tab', /no inventé/.test(txt), txt);
      check(tag + ': no ofrece agregar nada', (await page.getByRole('button', { name: 'Agregar a la canción' }).count()) === 0);
      check(tag + ': la letra queda igual', (await page.inputValue('#f-body')) === 'Hola mundo');
    }
    check(tag + ': sin errores', errors.length === 0, errors.join('|'));
    await ctx.close();
  }
  await b.close(); console.log(fails ? fails + ' FALLAS' : 'todo ok'); process.exit(fails ? 1 : 0);
})();
