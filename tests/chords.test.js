/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const assert = require('node:assert');
const C = require('../lib/chords.js');

let pass = 0;
let fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').join('\n     ')); }
}
const sp = (n) => ' '.repeat(n);

test('parseChord acepta acordes validos', () => {
  ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do#m', 'Fa#m', 'Sib', 'Mib7', 'Sim7', 'Solsus4', 'Do/Mi',
   'Sol/Si', 'C', 'G', 'Bb', 'Bm7', 'Cmaj7', 'Dsus4', 'Eb', 'Abm', 'Dm', 'Am7', 'Do7M', 'Lam', 'Re7'
  ].forEach((t) => assert.ok(C.parseChord(t), t));
});

test('parseChord rechaza lo que no es acorde', () => {
  ['Intro:', 'Casa', 'H', 'Hola', 'x2', '', 'La,', 'Mirar', 'Solo'].forEach((t) => assert.strictEqual(C.parseChord(t), null, t));
});

test('transposicion de la cancion original: Sol Sim Lam Re +2', () => {
  const v = C.view('{key: Sol}\n[Sol]Hola [Sim]mundo\n[Lam]Adios [Re]todos', { transpose: 2 });
  assert.strictEqual(C.toPlainText(v), 'La   Do#m\nHola mundo\nSim   Mi\nAdios todos');
  assert.strictEqual(v.info.soundKey, 'La');
});

test('en tonalidad de bemoles usa bemoles (+3 desde Sol da Sib)', () => {
  const v = C.view('{key: Sol}\n[Sol]a [Sim]b [Lam]c [Re]d', { transpose: 3 });
  const chords = v.lines[0].segs.map((s) => s.chord);
  assert.deepStrictEqual(chords, ['Sib', 'Rem', 'Dom', 'Fa']);
  assert.strictEqual(v.info.soundKey, 'Sib');
});

test('ida y vuelta (+n y -n) conserva los acordes', () => {
  const toks = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do#m', 'Fa#m', 'Sib', 'Mib7', 'Do/Mi', 'C', 'Bbm', 'G/B', 'Dsus4'];
  for (let n = 0; n < 12; n++) {
    toks.forEach((t) => {
      const a = C.transposeToken(t, n, { acc: 'sharp' });
      const b = C.transposeToken(a, -n, { acc: 'sharp' });
      assert.deepStrictEqual(C.parseChord(b), C.parseChord(t), t + ' n=' + n);
    });
  }
});

test('hispano <-> ingles', () => {
  assert.strictEqual(C.transposeToken('Do#m', 0, { notation: 'en' }), 'C#m');
  assert.strictEqual(C.transposeToken('C#m', 0, { notation: 'es' }), 'Do#m');
  assert.strictEqual(C.transposeToken('Sol/Si', 0, { notation: 'en' }), 'G/B');
  assert.strictEqual(C.transposeToken('Bb', 0, { notation: 'es', acc: 'flat' }), 'Sib');
  assert.strictEqual(C.transposeToken('Bb', 0, { notation: 'es', acc: 'sharp' }), 'La#');
});

test('cambiar de notacion respeta bemoles de la tonalidad', () => {
  const v = C.view('{key: Sib}\n[Sib]a [Fa]b [Solm]c [Mib]d', { notation: 'en' });
  assert.deepStrictEqual(v.lines[0].segs.map((s) => s.chord), ['Bb', 'F', 'Gm', 'Eb']);
});

test('sostenidos: nunca mezcla bemoles y sostenidos', () => {
  const src = '{key: Sib}\n[Sib]a [Fa#m]b [Reb]c [Mib]d [Sol#m]e [Lab/Do]f';
  const sharp = C.view(src, { acc: 'sharp' });
  assert.deepStrictEqual(sharp.lines[0].segs.map((s) => s.chord), ['La#', 'Fa#m', 'Do#', 'Re#', 'Sol#m', 'Sol#/Do']);
  assert.strictEqual(sharp.info.soundKey, 'La#');
  const flat = C.view(src, { acc: 'flat' });
  assert.deepStrictEqual(flat.lines[0].segs.map((s) => s.chord), ['Sib', 'Solbm', 'Reb', 'Mib', 'Labm', 'Lab/Do']);
  // en auto tambien queda todo igual (tonalidad de bemoles -> todo bemoles)
  const auto = C.view(src, {});
  assert.deepStrictEqual(auto.lines[0].segs.map((s) => s.chord), ['Sib', 'Solbm', 'Reb', 'Mib', 'Labm', 'Lab/Do']);
});

test('sostenidos tambien al guardar el tono (transposeText)', () => {
  assert.strictEqual(C.transposeText('[Sib]a [Reb]b', 0, { acc: 'sharp' }), '[La#]a [Do#]b');
});

test('bajos con barra se transponen', () => {
  assert.strictEqual(C.transposeToken('Sol/Si', 2, { acc: 'sharp' }), 'La/Do#');
});

test('capo: formas de Sol con capo 2 suena en La', () => {
  const v = C.view('{key: Sol}\n[Sol]a [Re]b', { transpose: 2, capo: 2 });
  assert.deepStrictEqual(v.lines[0].segs.map((s) => s.chord), ['Sol', 'Re']);
  assert.strictEqual(v.info.soundKey, 'La');
  assert.strictEqual(v.info.shapeKey, 'Sol');
  assert.deepStrictEqual(v.info.capoOptions[2], { capo: 2, shape: 'Sol', easy: true });
});

test('capo de la cancion: {capo: 2} suena un tono arriba de lo escrito', () => {
  const v = C.view('{key: Sol}\n{capo: 2}\n[Sol]a [Re]b');
  assert.strictEqual(v.info.soundKey, 'La');
  assert.deepStrictEqual(v.lines[0].segs.map((s) => s.chord), ['Sol', 'Re']);
  const v2 = C.view('{key: Sol}\n{capo: 2}\n[Sol]a [Re]b', { capo: 0 });
  assert.deepStrictEqual(v2.lines[0].segs.map((s) => s.chord), ['La', 'Mi']);
});

test('importar: acordes sobre la letra -> ChordPro -> texto plano (ida y vuelta)', () => {
  const plain = [
    'La' + sp(16) + 'Do#m',
    'Caminando bajo la lluvia ayer,',
    'Sim' + sp(10) + 'Mi',
    'Todo el camino fue cantar',
    '',
    'Fa#m' + sp(10) + 'Do#m',
    '¿Quién sabe? ¿Quién dirá?'
  ].join('\n');
  const r = C.importPlain(plain);
  assert.strictEqual(r.chordpro.split('\n')[0], '[La]Caminando bajo la [Do#m]lluvia ayer,');
  assert.strictEqual(C.toPlainText(C.view(r.chordpro)), plain);
});

test('importar: linea Intro con etiqueta', () => {
  const r = C.importPlain('Intro: La Do#m Sim Mi\n\nLa      Do#m\nHola mundo');
  const lines = r.chordpro.split('\n');
  assert.strictEqual(lines[0], '{comment: Intro}');
  assert.strictEqual(lines[1], '[La] [Do#m] [Sim] [Mi]');
  const v = C.view(r.chordpro);
  assert.strictEqual(v.lines[1].kind, 'chords');
});

test('importar: una letra que empieza con "La" no es linea de acordes', () => {
  const r = C.importPlain('La vida es bella\nMi casa es tu casa');
  assert.strictEqual(r.chordpro, 'La vida es bella\nMi casa es tu casa');
  assert.deepStrictEqual(r.ambiguous, []);
});

test('importar: palabra suelta tipo Sol solo cuenta si sigue una letra', () => {
  assert.strictEqual(C.importPlain('Sol\n\nHola').chordpro, 'Sol\n\nHola');
  assert.strictEqual(C.importPlain('Sol\nHola').chordpro, '[Sol]Hola');
});

test('importar: lineas solo de palabras debiles se marcan como dudosas', () => {
  const r = C.importPlain('Mi La\nHola mundo');
  assert.deepStrictEqual(r.ambiguous, [1]);
});

test('importar: etiquetas de seccion y corchetes en letras', () => {
  const r = C.importPlain('[Estribillo]\nHola [bis]');
  assert.strictEqual(r.chordpro, '{comment: Estribillo}\nHola (bis)');
});

test('looksLikeChordPro', () => {
  assert.ok(C.looksLikeChordPro('[Sol]Hola'));
  assert.ok(C.looksLikeChordPro('{title: X}\nHola'));
  assert.ok(!C.looksLikeChordPro('Sol Re\nHola'));
  assert.ok(!C.looksLikeChordPro('Hola [bis]'));
});

test('transposeText cambia acordes y {key:}', () => {
  const out = C.transposeText('{key: Sol}\n[Sol]Hola [Sim]mundo', 2);
  assert.strictEqual(out, '{key: La}\n[La]Hola [Do#m]mundo');
  assert.strictEqual(C.transposeText(out, -2), '{key: Sol}\n[Sol]Hola [Sim]mundo');
});

test('acorde mas largo que la silaba no pisa al siguiente', () => {
  const v = C.view('[Do#m]a[Sol]b');
  const p = C.toPlainLines(v);
  assert.strictEqual(p[0].text, 'Do#m Sol');
  assert.strictEqual(p[1].text, 'a    b');
});

console.log('\n' + pass + ' pasaron, ' + fail + ' fallaron');
process.exit(fail ? 1 : 0);
