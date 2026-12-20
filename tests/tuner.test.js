/* SPDX-License-Identifier: GPL-3.0-or-later */
'use strict';
const assert = require('node:assert');
const T = require('../lib/tuner.js');
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message.split('\n').join('\n     ')); }
}
function synth(freq, sr, n, harmonics, noise) {
  const b = new Float32Array(n);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 - 0.5; };
  for (let i = 0; i < n; i++) {
    let v = 0;
    (harmonics || [1]).forEach((a, h) => { v += a * Math.sin(2 * Math.PI * freq * (h + 1) * i / sr); });
    b[i] = 0.3 * v + (noise || 0) * rnd();
  }
  return b;
}
const cents = (a, b) => 1200 * Math.log2(a / b);

test('mapeo MIDI/frecuencia con La4 = 440 y 432', () => {
  assert.ok(Math.abs(T.midiToFreq(69, 440) - 440) < 1e-9);
  assert.ok(Math.abs(T.midiToFreq(69, 432) - 432) < 1e-9);
  assert.ok(Math.abs(T.midiToFreq(40, 440) - 82.4069) < 0.001); // Mi2
  assert.ok(Math.abs(T.freqToMidi(261.6256, 440) - 60) < 0.001);
});

test('nombres es/en, siempre con sostenidos', () => {
  assert.strictEqual(T.label(40, 'es'), 'Mi2');
  assert.strictEqual(T.label(40, 'en'), 'E2');
  assert.strictEqual(T.label(70, 'es'), 'La#4');
  assert.strictEqual(T.label(61, 'en'), 'C#4');
  for (let m = 24; m < 100; m++) assert.ok(!/b/.test(T.label(m, 'en').slice(1)) && !/b$/.test(T.noteName(m, 'es')));
});

test('referencia ajustable y limitada a 415-466', () => {
  assert.strictEqual(T.clampA4(400), 415);
  assert.strictEqual(T.clampA4(500), 466);
  assert.strictEqual(T.clampA4(442), 442);
  assert.strictEqual(T.clampA4('abc'), 440);
  const n = T.nearest(T.midiToFreq(69, 432), 432);
  assert.strictEqual(n.midi, 69); assert.ok(Math.abs(n.cents) < 0.001);
});

test('detecta cada cuerda de la guitarra (+ armonicos) a menos de 1 cent', () => {
  const sr = 48000;
  [40, 45, 50, 55, 59, 64].forEach((m) => {
    const f = T.midiToFreq(m, 440);
    const r = T.detect(synth(f, sr, 4096, [1, 0.6, 0.4, 0.25]), sr);
    assert.ok(r, 'sin deteccion en ' + T.label(m, 'es'));
    assert.ok(Math.abs(cents(r.freq, f)) < 1, T.label(m, 'es') + ': ' + cents(r.freq, f).toFixed(2) + ' cents');
  });
});

test('detecta desafinado: +20 y -30 cents', () => {
  const sr = 48000, f0 = T.midiToFreq(52, 440);
  [20, -30].forEach((c) => {
    const f = f0 * Math.pow(2, c / 1200);
    const r = T.detect(synth(f, sr, 4096, [1, 0.5, 0.3]), sr);
    const nr = T.nearest(r.freq, 440);
    assert.strictEqual(nr.midi, 52);
    assert.ok(Math.abs(nr.cents - c) < 1.5, nr.cents.toFixed(2) + ' vs ' + c);
  });
});

test('no confunde la octava con fundamental debil', () => {
  const sr = 48000, f = 110;
  const r = T.detect(synth(f, sr, 4096, [0.35, 1, 0.7, 0.4]), sr);
  assert.ok(r && Math.abs(cents(r.freq, f)) < 2, r && r.freq);
});

test('bajo (41 Hz) con frecuencia minima menor y ventana larga', () => {
  const sr = 48000, f = T.midiToFreq(28, 440);
  const r = T.detect(synth(f, sr, 8192, [1, 0.5, 0.3]), sr, { minFreq: 28 });
  assert.ok(r && Math.abs(cents(r.freq, f)) < 1.5, r && r.freq);
});

test('funciona con otras tasas de muestreo (44.1 kHz)', () => {
  const sr = 44100, f = T.midiToFreq(64, 440);
  const r = T.detect(synth(f, sr, 4096, [1, 0.4]), sr);
  assert.ok(r && Math.abs(cents(r.freq, f)) < 1);
});

test('silencio, ruido y senales debiles no dan nota', () => {
  const sr = 48000;
  assert.strictEqual(T.detect(new Float32Array(4096), sr), null);
  assert.strictEqual(T.detect(synth(110, sr, 4096, [1]).map((v) => v * 0.01), sr), null);
  assert.strictEqual(T.detect(synth(0, sr, 4096, [0], 1), sr), null);
});

test('tolera ruido moderado', () => {
  const sr = 48000, f = T.midiToFreq(57, 440);
  const r = T.detect(synth(f, sr, 4096, [1, 0.5], 0.08), sr);
  assert.ok(r && Math.abs(cents(r.freq, f)) < 3);
});

test('afinaciones: cantidad de cuerdas y cuerda mas cercana', () => {
  assert.strictEqual(T.tuningById('guitar').strings.length, 6);
  assert.strictEqual(T.tuningById('bass').strings.length, 4);
  assert.strictEqual(T.tuningById('ukulele').strings.length, 4);
  assert.strictEqual(T.tuningById('chromatic').strings.length, 0);
  assert.deepStrictEqual(T.tuningById('drop-d').strings.slice(0, 2), [38, 45]);
  assert.strictEqual(T.tuningById('inexistente').id, 'guitar');
  const g = T.tuningById('guitar').strings;
  assert.strictEqual(T.nearestString(T.midiToFreq(59.3, 440), g, 440), 4);
  assert.strictEqual(T.nearestString(100, [], 440), -1);
  T.TUNINGS.forEach((t) => assert.ok(t.id && t.name && Array.isArray(t.strings)));
});

test('suavizado logaritmico', () => {
  assert.strictEqual(T.smooth(null, 200, 0.35), 200);
  const s = T.smooth(100, 200, 0.5);
  assert.ok(Math.abs(s - Math.sqrt(2) * 100) < 1e-6);
});

test('timbre de referencia: graves con armonicos fuertes, sin pasar de 7 kHz', () => {
  const low = T.toneProfile(41.2), mid = T.toneProfile(329.6);
  assert.ok(low.partials[1] > low.partials[0], 'en el Mi grave el 2o armonico supera a la fundamental');
  assert.ok(low.partials.length >= 6 && mid.partials.length >= 4);
  assert.ok(T.toneProfile(110).partials[1] > T.toneProfile(110).partials[0] * 0.9);
  [41.2, 82.4, 196, 440, 1318, 3000].forEach((f) => {
    const p = T.toneProfile(f);
    assert.ok(p.gain >= 0.12 && p.gain <= 0.5 && p.duration > 2);
    p.partials.forEach((a, i) => assert.ok(a > 0 && f * (i + 1) < 7000));
  });
  assert.ok(T.toneProfile(NaN).partials.length > 0);
});

console.log('\n' + pass + ' pasaron, ' + fail + ' fallaron');
process.exit(fail ? 1 : 0);
