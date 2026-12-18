/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const C = require('../lib/chords.js');
const P = require('../lib/pdf.js');

const song = [
  '{title: Prueba}', '{key: Sol}',
  '{comment: Intro}', '[Sol] [Sim] [Lam] [Re]',
  '[Sol]Bajo la [Sim]luna cantó el ruiseñor,', '[Lam]¿Cuánto falta? ¿Ya llegó? (ñandú) — “bien”…', '',
  '[Fa#m]Vamos a bailar, [Re]vamos a reír'
].join('\n');

const v = C.view(song, { transpose: 2 });
const bytes = P.build({ title: 'Canción de prueba', artist: 'Tradicional', info: 'Suena en La', lines: C.toPlainLines(v) });
const out = path.join(process.env.TMPDIR || '/tmp', 'cancionero-test.pdf');
fs.writeFileSync(out, bytes);

assert.strictEqual(Buffer.from(bytes.slice(0, 5)).toString(), '%PDF-');

// literal con acentos y parentesis
assert.strictEqual(P.lit('a(b)\\ñ'), '(a\\(b\\)\\\\\\361)');

try {
  execFileSync('qpdf', ['--check', out], { stdio: 'pipe' });
  console.log('ok   qpdf --check');
} catch (e) {
  const msg = String(e.stdout || '') + String(e.stderr || '');
  if (/No syntax or stream encoding errors|no errors/i.test(msg)) console.log('ok   qpdf --check');
  else { console.log('FAIL qpdf:\n' + msg); process.exit(1); }
}

const txt = execFileSync('pdftotext', ['-layout', out, '-']).toString();
console.log(txt);
['Canción de prueba', 'Suena en La', 'La', 'Do#m', 'ruiseñor', 'Cuánto falta', 'ñandú', 'INTRO', 'Vamos a bailar'].forEach((s) => assert.ok(txt.includes(s), 'falta: ' + s));

// con diagramas de acordes (inicio y final)
const D = require('../lib/diagrams.js');
const dg = ['Do', 'Sol', 'Lam', 'Fa', 'Re7', 'Do#m'].map((n, i) => {
  const roots = [0, 7, 9, 5, 2, 1];
  const sfx = ['', '', 'm', '', '7', 'm'];
  return { name: n, layout: D.layout(D.voicings(roots[i], sfx[i]).list[0]) };
});
['start', 'end'].forEach((pos) => {
  const b3 = P.build({ title: 'Con acordes', artist: 'X', info: 'Suena en Do', diagrams: dg, diagramsAt: pos, lines: C.toPlainLines(v) });
  fs.writeFileSync(out, b3);
  try { execFileSync('qpdf', ['--check', out], { stdio: 'pipe' }); } catch (e) {
    const m = String(e.stdout || '') + String(e.stderr || '');
    if (!/No syntax or stream encoding errors/i.test(m)) { console.log('FAIL qpdf con diagramas:\n' + m); process.exit(1); }
  }
  const t = execFileSync('pdftotext', ['-layout', out, '-']).toString();
  assert.ok(t.includes('ACORDES') && t.includes('Fa') && t.includes('Do#m'), 'diagramas ' + pos);
  const idxA = t.indexOf('ACORDES'), idxL = t.indexOf('Vamos a bailar');
  assert.ok(pos === 'start' ? idxA < idxL : idxA > idxL, 'orden ' + pos);
  console.log('ok   pdf con diagramas al ' + (pos === 'start' ? 'inicio' : 'final'));
  if (pos === 'start') fs.copyFileSync(out, path.join(process.env.TMPDIR || '/tmp', 'cancionero-diagramas.pdf'));
});

// varias paginas
const many = [];
for (let i = 0; i < 120; i++) { many.push({ kind: 'chords', text: 'La   Mi' }); many.push({ kind: 'lyric', text: 'linea ' + i }); }
const b2 = P.build({ title: 'Larga', lines: many });
fs.writeFileSync(out, b2);
const info = execFileSync('pdfinfo', [out]).toString();
assert.ok(/Pages:\s+[2-9]/.test(info), info);
console.log('ok   pdf de varias paginas\n' + info.split('\n').filter((l) => /Pages|Title/.test(l)).join('\n'));
console.log('\nPDF OK');
