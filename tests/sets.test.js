/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const assert = require('node:assert');
const S = require('../lib/sets.js');
let pass = 0, fail = 0;
function test(n, f) { try { f(); pass++; console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n     ' + e.message); } }
test('nombre: limpia, recorta y tiene valor por defecto', () => {
  assert.strictEqual(S.cleanName('  Fogón \n del  sábado '), 'Fogón del sábado');
  assert.strictEqual(S.cleanName(''), 'Repertorio'); assert.strictEqual(S.cleanName(null), 'Repertorio');
  assert.strictEqual(S.cleanName('x'.repeat(100)).length, 60);
});
test('agregar, quitar y alternar sin duplicar ni mutar', () => {
  const a = S.make('r1', 'A', 1); const b = S.addSong(a, 's1', 2); const c = S.addSong(b, 's1', 3);
  assert.deepStrictEqual(a.ids, []); assert.deepStrictEqual(b.ids, ['s1']); assert.strictEqual(c, b);
  const d = S.addSong(b, 's2', 4); assert.deepStrictEqual(d.ids, ['s1', 's2']); assert.strictEqual(d.updatedAt, 4);
  assert.deepStrictEqual(S.removeSong(d, 's1').ids, ['s2']); assert.strictEqual(S.removeSong(d, 'zz'), d);
  assert.deepStrictEqual(S.toggle(d, 's2').ids, ['s1']); assert.deepStrictEqual(S.toggle(S.toggle(d, 's2'), 's2').ids.sort(), ['s1', 's2']);
});
test('mover: sube, baja y no se sale de rango', () => {
  let s = S.make('r', 'A'); ['a', 'b', 'c'].forEach((x) => { s = S.addSong(s, x); });
  assert.deepStrictEqual(S.move(s, 2, -1).ids, ['a', 'c', 'b']); assert.deepStrictEqual(S.move(s, 0, 1).ids, ['b', 'a', 'c']);
  assert.strictEqual(S.move(s, 0, -1), s); assert.strictEqual(S.move(s, 2, 1), s); assert.strictEqual(S.move(s, 5, -1), s); assert.deepStrictEqual(s.ids, ['a', 'b', 'c']);
});
test('vecinos para anterior y siguiente', () => {
  let s = S.make('r', 'A'); ['a', 'b', 'c'].forEach((x) => { s = S.addSong(s, x); });
  assert.deepStrictEqual(S.neighbors(s, 0), { prev: null, next: 'b' }); assert.deepStrictEqual(S.neighbors(s, 1), { prev: 'a', next: 'c' }); assert.deepStrictEqual(S.neighbors(s, 2), { prev: 'b', next: null });
  assert.deepStrictEqual(S.neighbors(s, -1), { prev: null, next: null });
});
test('prune saca canciones borradas y conserva el orden', () => {
  let s = S.make('r', 'A'); ['a', 'b', 'c', 'd'].forEach((x) => { s = S.addSong(s, x); });
  assert.deepStrictEqual(S.prune(s, ['d', 'a', 'c']).ids, ['a', 'c', 'd']); assert.strictEqual(S.prune(s, ['a', 'b', 'c', 'd']), s);
});
test('normalize: descarta datos malos y duplicados', () => {
  const r = S.normalize([{ id: 'ok1', name: ' Uno ', ids: ['a', 'a', 'b', 7, '<x>', 'c d'] }, { id: 'ok1', name: 'dup' }, { id: '../x', name: 'mal' }, null, 5, { id: 'ok2' }]);
  assert.strictEqual(r.length, 2); assert.deepStrictEqual(r[0].ids, ['a', 'b']); assert.strictEqual(r[0].name, 'Uno'); assert.strictEqual(r[1].name, 'Repertorio');
  assert.deepStrictEqual(S.normalize('no'), []); assert.deepStrictEqual(S.normalize(undefined), []);
  assert.strictEqual(S.normalize(Array.from({ length: 150 }, (_, i) => ({ id: 'r' + i }))).length, 100);
});
test('merge: reemplaza por id y suma los nuevos', () => {
  const cur = [{ id: 'a', name: 'A', ids: ['1'], updatedAt: 1 }, { id: 'b', name: 'B', ids: [], updatedAt: 1 }];
  const m = S.merge(cur, [{ id: 'b', name: 'B2', ids: ['2'] }, { id: 'c', name: 'C', ids: [] }, { id: '!!', name: 'x' }]);
  assert.deepStrictEqual(m.map((x) => x.id + ':' + x.name), ['a:A', 'b:B2', 'c:C']); assert.deepStrictEqual(m[1].ids, ['2']);
});
console.log('\n' + pass + ' pasaron, ' + fail + ' fallaron'); process.exit(fail ? 1 : 0);
