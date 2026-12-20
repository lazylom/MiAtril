/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const { chromium } = require('playwright');
const path = require('node:path');
const URL_ = 'file://' + path.resolve(__dirname, '../dist/test.html');
let fails = 0;
const check = (n, c, x) => { console.log((c ? 'ok   ' : 'FAIL ') + n + (c ? '' : '  -> ' + (x || ''))); if (!c) fails++; };
const MOCK = (mode, web) => `
  window.__calls = [];
  window.claude = { use: async (n) => {
    if (n !== 'sample') return null;
    const f = async () => { throw {code:'invalid_request'}; };
    f.limits = async () => ({ maxPromptBytes: 262144, ${web ? 'webSearch: true,' : ''} images: { maxCount: 3, maxInputBytes: 20e6, mediaTypes: ['image/png'] } });
    f.json = (prompt, o) => new Promise((res, rej) => {
      window.__calls.push({ prompt, web: !!o.webSearch });
      if ('${mode}' === 'err') return setTimeout(() => rej({code:'rate_limited'}), 80);
      if ('${mode}' === 'noidea') return setTimeout(() => res({identified:false,title:'',artist:'',confidence:'baja',key:'',capo:0,text:'',sources:[],warnings:['No reconozco la letra']}), 80);
      setTimeout(() => res({identified:true,title:'Cancion Rara',artist:'Grupo X',confidence:'media',key:'Sib',capo:3,
        text:'Sib        Fa#m\\nHola mundo cruel\\nSol#m      Do\\nAdios mundo feliz',
        sources:[{title:'Acordes ok',url:'https://example.com/a'},{title:'Mala',url:'javascript:alert(1)'},{title:'http',url:'http://x.com'}],
        warnings:['Tono según una sola fuente']}), 80);
    });
    return f;
  } };`;
(async () => {
  const b = await chromium.launch();
  for (const [mode, web] of [['ok', true], ['ok', false], ['err', true], ['noidea', true]]) {
    const tag = mode + (web ? '+web' : '');
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(MOCK(mode, web));
    await page.goto(URL_);
    await page.waitForSelector('.row');
    await page.getByRole('button', { name: 'Nueva canción' }).click();
    await page.waitForSelector('#f-body');
    await page.getByRole('button', { name: 'Buscar acordes con IA' }).click();
    check(tag + ': sin letra avisa', /Pegá primero/.test(await page.locator('.aipanel').innerText()));
    await page.fill('#f-title', 'Mi pista');
    await page.fill('#f-body', 'Hola mundo cruel\nAdios mundo feliz');
    await page.getByRole('button', { name: 'Buscar acordes con IA' }).click();
    await page.waitForFunction(() => window.__calls.length === 1);
    const call = await page.evaluate(() => window.__calls[0]);
    check(tag + ': webSearch ' + (web ? 'pedido' : 'no pedido'), call.web === web);
    check(tag + ': prompt con letra y pista', /Hola mundo cruel/.test(call.prompt) && /Mi pista/.test(call.prompt));
    await page.waitForFunction(() => { const p = document.querySelector('.aipanel'); return p && !p.hidden && !/Identificando/.test(p.innerText); });
    const txt = await page.locator('.aipanel').innerText();
    if (mode === 'ok') {
      check(tag + ': muestra identificacion y confianza', /Cancion Rara/.test(txt) && /media/.test(txt));
      check(tag + ': solo fuentes https', (await page.locator('.aipanel a').count()) === 1 && /example\.com/.test(await page.locator('.aipanel a').getAttribute('href')));
      check(tag + ': aviso de propuesta', /propuesta/.test(txt));
      check(tag + ': no pisa la letra antes de confirmar', (await page.inputValue('#f-body')) === 'Hola mundo cruel\nAdios mundo feliz');
      if (web) await page.screenshot({ path: '/tmp/cancionero-shots/v4-panel.png' });
      await page.getByRole('button', { name: 'Usar estos acordes' }).click();
      check(tag + ': pone acordes en el texto', /Sib\s+Fa#m/.test(await page.inputValue('#f-body')));
      check(tag + ': respeta el titulo que ya habia', (await page.inputValue('#f-title')) === 'Mi pista');
      check(tag + ': completa artista y capo', (await page.inputValue('#f-artist')) === 'Grupo X' && (await page.inputValue('#f-capo')) === '3');
      check(tag + ': vista previa en sostenidos', /La#/.test(await page.locator('#prev').innerText()), await page.locator('#prev').innerText());
    } else if (mode === 'err') {
      check(tag + ': error de limite', /cupo de uso/.test(txt));
    } else {
      check(tag + ': no inventa acordes', /no inventé/.test(txt) && /No reconozco/.test(txt));
      check(tag + ': texto intacto', (await page.inputValue('#f-body')) === 'Hola mundo cruel\nAdios mundo feliz');
    }
    check(tag + ': sin errores de consola', errors.length === 0, errors.join('|'));
    await ctx.close();
  }
  await b.close();
  console.log(fails ? 'FALLOS ' + fails : 'AI2 OK');
  process.exit(fails ? 1 : 0);
})();
