/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const assert = require('node:assert');
const M = require('../lib/merge.js');
let pass = 0, fail = 0;
function test(n, f) { try { f(); pass++; console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n     ' + e.message); } }
const SRC = [
  'Intro: La  Mi',
  '',
  'Verso',
  'La            Mi',
  'Quiero cantar esta cancion',
  'Fa#m        Re',
  'Con todo mi corazon',
  '',
  'Estribillo',
  'La          Mi',
  'Vamos todos juntos ya',
].join('\n');
const strip = (t) => t.replace(/\[[^\]]*\]/g, '');
test('misma letra: los acordes caen en la misma silaba', () => {
  const r = M.merge('Quiero cantar esta cancion\nCon todo mi corazon\n\nVamos todos juntos ya', SRC);
  assert.ok(/^\[La\]Quiero cantar \[Mi\]esta cancion$/m.test(r.text), r.text);
  assert.ok(/^\[Fa#m\]Con todo mi \[Re\]corazon$/m.test(r.text), r.text);
  assert.strictEqual(r.stats.bare, 0);
});
test('no cambia ni una palabra de tu letra', () => {
  const mine = 'Quiero cantar esta canción\nCon todo mi corazón\nVamos todos juntos ya';
  const r = M.merge(mine, SRC);
  assert.strictEqual(strip(r.text).split('\n').filter((l) => l && !l.startsWith('{') && l.trim()).join('\n').replace(/\[[^\]]*\]/g, ''), mine, r.text);
});
test('acentos y mayusculas no importan para emparejar', () => {
  const r = M.merge('QUIERO CANTAR ESTA CANCIÓN', SRC);
  assert.ok(r.text.includes('[La]QUIERO'), r.text);
  assert.strictEqual(r.stats.matched, 1);
});
test('conserva secciones y lineas solo de acordes de la fuente', () => {
  const r = M.merge('Quiero cantar esta cancion', SRC);
  assert.ok(/\{comment: Verso\}/.test(r.text) && /^\[La\] \[Mi\]|\[La\]\s+\[Mi\]|\[La\].*\[Mi\]/m.test(r.text), r.text);
});
test('letra de la fuente que vos no tenes no se copia', () => {
  const r = M.merge('Quiero cantar esta cancion', SRC);
  assert.ok(!/corazon|juntos/.test(r.text), r.text);
});
test('tus lineas que no estan en la fuente quedan sin acordes y avisa', () => {
  const r = M.merge('Quiero cantar esta cancion\nUna linea nueva totalmente distinta aqui\nCon todo mi corazon', SRC);
  assert.ok(r.text.includes('\nUna linea nueva totalmente distinta aqui\n'), r.text);
  assert.strictEqual(r.stats.bare, 1);
  assert.ok(r.warnings.some((w) => /sin acordes/.test(w)));
});
test('letra adaptada con las mismas lineas: acordes por posicion', () => {
  const adapted = 'Quiero jugar en el patio hoy\nAbrazo a mis amigos fiel\nSaltamos y reimos ya';
  const r = M.merge(adapted, SRC);
  assert.strictEqual(r.stats.mode, 'posicion');
  assert.strictEqual(r.stats.matched, 3);
  const lines = r.text.split('\n').filter((l) => /\[/.test(l) && /[a-z]{3}/.test(strip(l)));
  assert.strictEqual(lines.length, 3, r.text);
  assert.ok(lines[0].startsWith('[La]') && lines[1].startsWith('[Fa#m]') && lines[2].startsWith('[La]'), r.text);
  assert.ok(r.warnings.some((w) => /posición/.test(w)));
});
test('menos palabras en tu linea: el acorde se reubica proporcionalmente', () => {
  const r = M.merge('Quiero cantar hoy', SRC);
  const l = r.text.split('\n').find((x) => /Quiero/.test(x));
  assert.ok(/^\[La\]Quiero /.test(l) && /\[Mi\]/.test(l), l);
  assert.ok(r.stats.approx >= 1);
});
test('fuente en ChordPro tambien sirve', () => {
  const r = M.merge('Hola mundo cruel', '{title: X}\n[La]Hola [Mi]mundo cruel');
  assert.ok(r.text.includes('[La]Hola [Mi]mundo cruel'), r.text);
  assert.ok(r.text.startsWith('{title: X}'));
});
test('si la fuente no tiene acordes o falta tu letra, no inventa', () => {
  assert.strictEqual(M.merge('Hola', 'solo texto sin nada').text, '');
  assert.strictEqual(M.merge('', SRC).text, '');
  assert.ok(M.merge('Hola', 'solo texto sin nada').warnings.length >= 1);
});
test('acordes al final de la linea y nunca dos blancos seguidos', () => {
  const r = M.merge('Uno dos\n\n\n\nTres cuatro', '   La\nUno dos\n\n\n\n   Mi\nTres cuatro');
  assert.ok(!/\n\n\n/.test(r.text), JSON.stringify(r.text));
  assert.ok(/\[La\]/.test(r.text) && /\[Mi\]/.test(r.text));
});
test('similitud', () => {
  assert.strictEqual(M.sim('Hola Mundo', 'hola   mundo!'), 1);
  assert.ok(M.sim('quiero cantar', 'quiero bailar') > 0.4 && M.sim('uno dos', 'tres cuatro') === 0);
  assert.ok(M.sim('corazon', 'corazón') === 1);
});
console.log('\n' + pass + ' pasaron, ' + fail + ' fallaron'); process.exit(fail ? 1 : 0);
