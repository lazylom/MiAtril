/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const assert = require('node:assert');
const D = require('../lib/diagrams.js');

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').join('\n     ')); }
}
const mod = (n) => ((n % 12) + 12) % 12;
const NAMES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

test('cada digitacion de cada acorde suena bien (12 raices x 14 tipos)', () => {
  const bad = [];
  let total = 0;
  Object.keys(D.TONES).forEach((q) => {
    const tones = D.TONES[q];
    // se exige todo salvo la quinta justa (puede omitirse)
    const required = tones.filter((t) => !(t === 7 && tones.length > 3));
    for (let root = 0; root < 12; root++) {
      const suffix = { maj: '', m: 'm', '7': '7', m7: 'm7', maj7: 'maj7', sus4: 'sus4', sus2: 'sus2', dim: 'dim', aug: 'aug', '6': '6', m6: 'm6', '9': '9', add9: 'add9', m7b5: 'm7b5', '5': '5' }[q];
      const r = D.voicings(root, suffix);
      if (r.quality !== q) { bad.push(NAMES[root] + suffix + ': tipo ' + r.quality); continue; }
      if (!r.list.length) {
        // sus2 solo existe con forma de La; las demas deben tener al menos una
        bad.push(NAMES[root] + suffix + ': sin digitaciones');
        continue;
      }
      r.list.forEach((v) => {
        total++;
        const notes = D.sounding(v);
        const set = new Set(notes.map((n) => mod(n - root)));
        const ok = [...set].every((n) => tones.includes(n)) && required.every((n) => set.has(n)) && notes.length >= (q === '5' ? 3 : 4 - (q === 'dim' || q === 'm7b5' ? 0 : 1)) && mod(notes[0] - root) === 0;
        if (!ok) bad.push(NAMES[root] + suffix + ' [' + D.describe(v) + '] notas=' + [...set].sort((a, b) => a - b));
        if (v.frets.length !== 6) bad.push('largo: ' + NAMES[root] + suffix);
        if (Math.max(...v.frets) > 14) bad.push('traste muy alto: ' + NAMES[root] + suffix + ' [' + D.describe(v) + ']');
      });
    }
  });
  console.log('     digitaciones verificadas: ' + total);
  assert.deepStrictEqual(bad, []);
});

test('formas clasicas exactas', () => {
  const d = (root, sfx) => D.describe(D.voicings(root, sfx).list[0]);
  assert.strictEqual(d(0, ''), 'x 3 2 0 1 0');
  assert.strictEqual(d(7, ''), '3 2 0 0 0 3');
  assert.strictEqual(d(2, ''), 'x x 0 2 3 2');
  assert.strictEqual(d(9, 'm'), 'x 0 2 2 1 0');
  assert.strictEqual(d(4, 'm'), '0 2 2 0 0 0');
  const has = (r, sfx, str) => assert.ok(D.voicings(r, sfx).list.map(D.describe).includes(str), str + ' falta');
  has(5, '', '1 3 3 2 1 1'); // Fa con cejilla
  has(11, 'm', 'x 2 4 4 3 2'); // Si menor
  has(1, '', 'x 4 6 6 6 4'); // Do# mayor (forma de La, traste 4)
  assert.strictEqual(d(7, '7'), '3 2 0 0 0 1');
});

test('Fa mayor trae cejilla de 6 cuerdas', () => {
  const L = D.layout(D.voicings(5, '').list.find((v) => D.describe(v) === '1 3 3 2 1 1'));
  assert.strictEqual(L.barres.length, 1);
  assert.strictEqual(L.barres[0].x1, L.x0);
  assert.strictEqual(L.barres[0].x2, L.x0 + L.dx * 5);
});

test('traste inicial se muestra cuando la posicion es alta', () => {
  const L = D.layout(D.voicings(1, '').list.find((v) => D.describe(v) === 'x 4 6 6 6 4')); // Do#
  assert.strictEqual(L.base, 4);
  assert.strictEqual(L.baseLabel.text, '4');
});

test('tipos raros se aproximan y avisan que no son exactos', () => {
  const r = D.voicings(0, 'maj9');
  assert.strictEqual(r.quality, 'maj7');
  assert.strictEqual(r.exact, false);
  assert.strictEqual(D.voicings(0, 'm9').quality, 'm7');
  assert.strictEqual(D.voicings(7, '7sus4').quality, 'sus4');
  assert.strictEqual(D.voicings(0, '').exact, true);
});

test('svg se genera sin texto externo', () => {
  const s = D.svg(D.voicings(0, '').list[0], 80);
  assert.ok(s.startsWith('<svg') && s.endsWith('</svg>'));
  assert.ok(!/[<>]script/i.test(s));
});

test('hay varias variantes por acorde y no se repiten', () => {
  const common = ['', 'm', '7', 'm7', 'maj7'];
  const counts = [];
  for (let root = 0; root < 12; root++) common.forEach((sfx) => {
    const l = D.voicings(root, sfx).list;
    const keys = l.map((v) => v.frets.join(','));
    assert.strictEqual(new Set(keys).size, keys.length, 'duplicadas en ' + NAMES[root] + sfx);
    assert.ok(l.length >= 2, 'pocas variantes en ' + NAMES[root] + sfx + ': ' + l.length);
    assert.ok(l.length <= 8);
    l.forEach((v) => assert.ok(v.label && v.label.length > 3));
    counts.push(l.length);
  });
  console.log('     variantes por acorde comun: min ' + Math.min(...counts) + ', max ' + Math.max(...counts));
});

test('variantes conocidas', () => {
  const all = (r, s) => D.voicings(r, s).list.map(D.describe);
  assert.ok(all(7, '').includes('3 2 0 0 3 3'), 'Sol con 4 dedos');
  assert.ok(all(0, '').includes('x 3 2 0 1 x'), 'Do facil');
  assert.ok(all(5, '').includes('x x 3 2 1 1'), 'Fa facil');
  assert.ok(all(9, '5').includes('x 0 2 2 x x'), 'La5');
  assert.ok(all(4, '5').includes('0 2 2 x x x'), 'Mi5');
  assert.ok(all(2, '').includes('x 5 7 7 7 5'), 'Re con cejilla en el 5');
});

console.log('\n' + pass + ' pasaron, ' + fail + ' fallaron');
process.exit(fail ? 1 : 0);
