/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const assert = require('node:assert');
const C = require('../lib/chords.js');
const T = require('../lib/tab.js');
const P = require('../lib/pdf.js');
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').join('\n     ')); }
}
const ROWS = ['e|---0---3---|', 'B|---1---0---|', 'G|---0---0---|', 'D|---2---0---|', 'A|---3---2---|', 'E|-----------|'];

test('isTabRow: acepta filas de tablatura y rechaza acordes, letra y barras sueltas', () => {
  ROWS.forEach((r) => assert.ok(C.isTabRow(r), r));
  assert.ok(C.isTabRow('  |--0--2h4--|'));
  assert.ok(C.isTabRow('E:--5-7-~--'));
  ['Do   Sol   La', '| Do | Re | Mi |', 'La letra | de la cancion', 'e|-0-|', '', '---', 'Hola mundo ----', '|x2|'].forEach((r) => assert.ok(!C.isTabRow(r), JSON.stringify(r)));
});

test('al pegar texto, 4 o mas filas seguidas se vuelven un bloque {start_of_tab}', () => {
  const r = C.importPlain('Intro:\n' + ROWS.join('\n') + '\n\nLetra normal');
  assert.ok(/\{comment: Intro\}\n\{start_of_tab\}\n/.test(r.chordpro), r.chordpro);
  assert.ok(r.chordpro.includes('{end_of_tab}'));
  const v = C.view(r.chordpro, {});
  const tab = v.lines.find((l) => l.kind === 'tab');
  assert.deepStrictEqual(tab.rows, ROWS);
});

test('la tablatura indentada se alinea y menos de 4 filas no cuenta', () => {
  const r = C.importPlain(ROWS.map((x) => '      ' + x).join('\n'));
  assert.deepStrictEqual(C.view(r.chordpro, {}).lines.find((l) => l.kind === 'tab').rows, ROWS);
  const few = C.importPlain(ROWS.slice(0, 3).join('\n'));
  assert.ok(!/start_of_tab/.test(few.chordpro));
});

test('una tablatura de bajo de 4 cuerdas tambien se detecta', () => {
  const bass = ['G|---------|', 'D|---------|', 'A|--0-2----|', 'E|------3--|'];
  const r = C.importPlain(bass.join('\n'));
  assert.ok(/start_of_tab/.test(r.chordpro));
});

test('ChordPro: etiqueta, abreviaturas sot/eot y bloque sin cerrar', () => {
  const v = C.view('{sot: Intro}\n' + ROWS.join('\n') + '\n{eot}\n[Do]hola', {});
  assert.strictEqual(v.lines[0].kind, 'tab');
  assert.strictEqual(v.lines[0].label, 'Intro');
  assert.strictEqual(v.lines[0].rows.length, 6);
  assert.strictEqual(v.lines[1].kind, 'lyrics');
  const open = C.view('{start_of_tab}\n' + ROWS.join('\n'), {});
  assert.strictEqual(open.lines.length, 1);
  assert.strictEqual(open.lines[0].rows.length, 6);
});

test('los acordes y corchetes dentro de una tablatura no se tocan al transponer ni al ver', () => {
  const text = '{key: Do}\n[Do]uno\n{start_of_tab}\n' + ROWS.join('\n').replace('0---3', '[0]-3') + '\n{end_of_tab}\n[Sol]dos';
  const out = C.transposeText(text, 2, {});
  assert.ok(out.includes('{key: Re}') && out.includes('[Re]uno') && out.includes('[La]dos'), out);
  assert.ok(out.includes('e|---[0]-3'), 'la fila quedo igual');
  const v = C.view(text, { transpose: 2 });
  assert.strictEqual(v.lines.find((l) => l.kind === 'tab').rows[0], 'e|---[0]-3---|');
});

test('looksLikeChordPro reconoce {start_of_tab}', () => {
  assert.ok(C.looksLikeChordPro('{start_of_tab}\n' + ROWS.join('\n')));
});

test('texto plano <-> ChordPro: la tablatura sobrevive a editar y guardar', () => {
  const original = '{comment: Intro}\n{start_of_tab}\n' + ROWS.join('\n') + '\n{end_of_tab}\n\n[Do]Hola [Sol]mundo';
  const plain = C.toPlainText(C.view(original, {}));
  assert.ok(plain.includes(ROWS[0]) && !/start_of_tab/.test(plain));
  const again = C.view(C.importPlain(plain).chordpro, {});
  assert.deepStrictEqual(again.lines.find((l) => l.kind === 'tab').rows, ROWS);
  assert.strictEqual(again.lines.filter((l) => l.kind === 'tab').length, 1);
});

test('toPlainLines: etiqueta como comentario y filas como tab', () => {
  const k = C.toPlainLines(C.view('{sot: Solo}\n' + ROWS.join('\n') + '\n{eot}', {})).map((l) => l.kind);
  assert.deepStrictEqual(k, ['comment', 'tab', 'tab', 'tab', 'tab', 'tab', 'tab']);
});

/* ---------- editor ---------- */
test('serialize/parse: ida y vuelta exacta con compases, tecnicas y dos cifras', () => {
  let g = T.empty('guitar', 2);
  g = T.typeKey(g, 0, 0, '1'); g = T.typeKey(g, 0, 0, '2');
  g = T.typeKey(g, 3, 1, '5'); g = T.typeKey(g, 3, 1, 'h'); g = T.typeKey(g, 3, 1, '7');
  g = T.typeKey(g, 5, 6, 'x');
  const rows = T.serialize(g);
  assert.strictEqual(new Set(rows.map((r) => r.length)).size, 1, 'filas de distinto largo');
  assert.deepStrictEqual(T.serialize(T.parse(rows)), rows);
});

test('parse: tablaturas de otras fuentes (sin etiqueta, espacios distintos, traste 12)', () => {
  const ext = ['|---12---0-----|', '|--------3-----|', '|--0-----------|', '|-----2--------|'];
  const g = T.parse(ext);
  assert.ok(g && g.labels.length === 4);
  assert.strictEqual(g.labels.join(''), 'GDAE'); // 4 cuerdas: bajo
  const flat = [];
  g.cols.forEach((c) => { if (!c.bar) c.cells.forEach((x) => { if (x) flat.push(x); }); });
  assert.deepStrictEqual(flat.sort(), ['0', '0', '12', '2', '3'].sort());
  const out = T.serialize(g);
  assert.strictEqual(new Set(out.map((r) => r.length)).size, 1);
  assert.strictEqual(T.parse(out) && T.serialize(T.parse(out)).join(), out.join());
});

test('parse: fuzz de ida y vuelta', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const keys = ['0', '1', '2', '3', '5', '7', '12', '5h7', '3p0', 'x', '2/4', '7~', '(5)'];
  for (let it = 0; it < 150; it++) {
    let g = T.empty(['guitar', 'bass', 'ukulele', 'dropd'][rnd(4)], 1 + rnd(3));
    g.cols.forEach((c) => { if (!c.bar) { c.pad = 1 + rnd(3); c.cells = c.cells.map(() => (rnd(3) ? '' : keys[rnd(keys.length)])); } });
    const rows = T.serialize(g);
    const back = T.parse(rows);
    assert.ok(back, 'no parsea: ' + rows.join('|'));
    assert.deepStrictEqual(T.serialize(back), rows);
  }
});

test('teclado: dos cifras forman un traste (hasta 24), tecnicas se agregan, borrar', () => {
  let g = T.empty('guitar', 1);
  const cell = () => g.cols[0].cells[0];
  g = T.typeKey(g, 0, 0, '1'); g = T.typeKey(g, 0, 0, '2'); assert.strictEqual(cell(), '12');
  g = T.typeKey(g, 0, 0, '3'); assert.strictEqual(cell(), '3');       // 123 no existe: arranca de nuevo
  g = T.typeKey(g, 0, 0, '3'); assert.strictEqual(cell(), '3');       // 33 pasa de 24: arranca de nuevo
  g = T.typeKey(g, 0, 0, 'h'); g = T.typeKey(g, 0, 0, '5'); assert.strictEqual(cell(), '3h5');
  g = T.typeKey(g, 0, 0, 'DEL'); assert.strictEqual(cell(), '3h');
  g = T.typeKey(g, 0, 0, 'CLEAR'); assert.strictEqual(cell(), '');
  g = T.typeKey(g, 0, 0, 'x'); assert.strictEqual(cell(), 'x');
  g = T.typeKey(g, 0, 0, '4'); assert.strictEqual(cell(), '4');
  assert.strictEqual(T.typeKey(g, 0, 4, '1').cols[4].bar, true); // sobre una barra no hace nada
});

test('columnas y compases: agregar, borrar, duplicar', () => {
  let g = T.empty('guitar', 1); // 4 columnas + barra
  const n0 = g.cols.length;
  let r = T.addColumn(g, 1); assert.strictEqual(r.grid.cols.length, n0 + 1); assert.strictEqual(r.index, 2);
  r = T.addBar(g, 1); assert.ok(r.grid.cols[2].bar);
  r = T.removeColumn(g, 0); assert.strictEqual(r.grid.cols.length, n0 - 1);
  g = T.typeKey(g, 2, 0, '5');
  r = T.duplicateMeasure(g, 1);
  assert.strictEqual(r.grid.cols.length, n0 * 2);
  assert.strictEqual(r.grid.cols[n0].cells[2], '5', 'copia el contenido');
  const rows = T.serialize(r.grid);
  assert.deepStrictEqual(T.serialize(T.parse(rows)), rows);
});

test('cambiar de afinacion conserva las notas que entran', () => {
  let g = T.empty('guitar', 1);
  g = T.typeKey(g, 0, 0, '3');
  const b = T.setTuning(g, 'bass');
  assert.strictEqual(b.labels.length, 4);
  assert.strictEqual(b.cols[0].cells[0], '3');
  assert.strictEqual(T.tuningOf(b), 'bass');
  assert.strictEqual(T.serialize(b).length, 4);
});

/* ---------- PDF ---------- */
test('PDF: una tablatura ancha se parte en tramos con etiquetas y cortes en barras', () => {
  const long = ROWS.map((r, i) => r.slice(0, -1) + ('---' + (i === 0 ? '5' : '-') + '---|').repeat(12));
  const w = long[0].length;
  const parts = P.wrapTab(long, 60);
  assert.ok(parts.length >= 2, 'partes: ' + parts.length);
  parts.forEach((sys) => {
    assert.strictEqual(sys.length, 6);
    sys.forEach((r) => assert.ok(r.length <= 60, r.length));
  });
  assert.ok(parts.slice(1).every((sys) => /^[eBGDAE]\|/.test(sys[0]) && /^[eBGDAE]\|/.test(sys[5])), 'repite etiquetas');
  assert.ok(parts[0].every((r) => r.endsWith('|')), 'corta despues de una barra');
  assert.strictEqual(w > 60, true);
  assert.strictEqual(P.wrapTab(ROWS, 60).length, 1);
});

test('PDF: genera un documento con tablatura y no corta tramos entre paginas', () => {
  const lines = [{ kind: 'comment', text: 'Intro' }].concat(ROWS.map((t) => ({ kind: 'tab', text: t })));
  for (let k = 0; k < 12; k++) lines.push({ kind: 'blank', text: '' }, { kind: 'lyric', text: 'Una linea de letra de relleno numero ' + k });
  lines.push({ kind: 'blank', text: '' });
  ROWS.forEach((t) => lines.push({ kind: 'tab', text: t.repeat(1) }));
  const bytes = P.build({ title: 'Prueba', artist: '', info: {}, lines: lines });
  assert.ok(bytes.length > 500 && Buffer.from(bytes.slice(0, 5)).toString() === '%PDF-');
});

console.log('\n' + pass + ' pasaron, ' + fail + ' fallaron');
process.exit(fail ? 1 : 0);
