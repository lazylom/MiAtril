/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const assert = require('node:assert');
const M = require('../lib/metro.js');
let pass = 0, fail = 0;
function test(n, f) { try { f(); pass++; console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n     ' + e.message); } }
test('clampBpm', () => { assert.strictEqual(M.clampBpm(10), 30); assert.strictEqual(M.clampBpm(999), 240); assert.strictEqual(M.clampBpm('120.4'), 120); assert.strictEqual(M.clampBpm(NaN), 100); });
test('nombres de tempo', () => { [[30, 'Largo'], [50, 'Larghetto'], [60, 'Adagio'], [72, 'Andante'], [100, 'Moderato'], [119, 'Allegro moderato'], [120, 'Allegro'], [170, 'Vivace'], [180, 'Presto'], [200, 'Presto'], [201, 'Prestissimo'], [240, 'Prestissimo']].forEach((c) => assert.strictEqual(M.tempoName(c[0]), c[1], c[0])); });
test('compases: todos empiezan con acento fuerte', () => { M.SIGNATURES.forEach((s) => { assert.strictEqual(s.accents[0], 2); assert.ok(s.accents.slice(1).every((a) => a < 2)); }); assert.strictEqual(M.signatureById('x').id, '4/4'); assert.strictEqual(M.signatureById('6/8').accents.length, 6); });
test('tap tempo', () => {
  assert.strictEqual(M.tapBpm([]), null); assert.strictEqual(M.tapBpm([1000]), null);
  assert.strictEqual(M.tapBpm([0, 500, 1000, 1500]), 120);
  assert.strictEqual(M.tapBpm([0, 600, 1200]), 100);
  assert.strictEqual(M.tapBpm([0, 500, 1000, 9000, 9600, 10200]), 100, 'tras una pausa larga se empieza de nuevo');
  assert.strictEqual(M.tapBpm([0, 5000]), null, 'una pausa larga entre dos toques no cuenta');
  assert.strictEqual(M.tapBpm([0, 100]), 240);
});
test('segundos por pulso', () => { assert.strictEqual(M.beatSeconds(120), 0.5); assert.strictEqual(M.beatSeconds(1000), 0.25); });
console.log('\n' + pass + ' pasaron, ' + fail + ' fallaron'); process.exit(fail ? 1 : 0);
