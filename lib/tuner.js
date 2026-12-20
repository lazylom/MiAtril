/* SPDX-License-Identifier: GPL-3.0-or-later */
/*
 * tuner.js - afinador (sin DOM, sin red, sin audio): detección de tono, notas y afinaciones.
 * Funciona en node y en el navegador (global Tuner).
 *
 * detect(buffer, sampleRate, {minFreq, maxFreq}) -> { freq, clarity } | null
 *   Método NSDF (McLeod): autocorrelación normalizada + interpolación parabólica.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Tuner = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
  var EN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  function mod(n, m) { return ((n % m) + m) % m; }
  // Timbre de la nota de referencia. Un parlante de celular casi no reproduce por debajo de ~150 Hz, asi que
  // en las notas graves se refuerzan los armonicos 2 a 5: el oido reconstruye la fundamental y se oye la nota.
  // Devuelve amplitudes relativas de los armonicos (indice 0 = fundamental), la ganancia y la duracion.
  function toneProfile(freq) {
    var f = +freq > 0 ? +freq : 440, partials, n;
    if (f < 160) {
      var w = Math.max(0, Math.min(1, (160 - f) / 120)); // 0 a 160 Hz, 1 a 40 Hz o menos
      partials = [1 - 0.55 * w, 0.8 + 0.2 * w, 0.75 + 0.25 * w, 0.55 + 0.35 * w, 0.4 + 0.3 * w, 0.28, 0.18, 0.1];
    } else partials = [1, 0.55, 0.38, 0.22, 0.12, 0.07];
    var top = 0; for (n = 0; n < partials.length; n++) top += partials[n];
    // los armonicos que pasan de ~7 kHz no aportan y pueden alias
    partials = partials.filter(function (_, i) { return f * (i + 1) < 7000; });
    var gain = Math.min(0.5, 0.32 * Math.sqrt(220 / Math.max(f, 40)) * (partials.length ? 2.2 / Math.max(1, top) * 1.8 : 1));
    return { partials: partials, gain: Math.max(0.12, gain), duration: f < 100 ? 3.4 : 2.8 };
  }
  function clampA4(a) { a = +a; if (!isFinite(a)) return 440; return Math.min(466, Math.max(415, Math.round(a * 10) / 10)); }

  // Numero MIDI (La4 = 69) <-> frecuencia, segun la referencia de La4.
  function midiToFreq(m, a4) { return (a4 || 440) * Math.pow(2, (m - 69) / 12); }
  function freqToMidi(f, a4) { return 69 + 12 * Math.log(f / (a4 || 440)) / Math.LN2; }

  // Siempre con sostenidos (nunca bemoles), como el resto de la app.
  function noteName(midi, notation) {
    var names = notation === 'en' ? EN : ES;
    return names[mod(Math.round(midi), 12)];
  }
  function octave(midi) { return Math.floor(Math.round(midi) / 12) - 1; }
  function label(midi, notation) { return noteName(midi, notation) + octave(midi); }

  // Nota mas cercana: { midi, cents (-50..50), freq }
  function nearest(freq, a4) {
    var m = freqToMidi(freq, a4);
    var r = Math.round(m);
    return { midi: r, cents: (m - r) * 100, freq: freq };
  }

  // Afinaciones: cuerdas de la mas grave a la mas aguda, como numeros MIDI.
  var TUNINGS = [
    { id: 'guitar', inst: 'Guitarra', name: 'Estándar', strings: [40, 45, 50, 55, 59, 64] },
    { id: 'drop-d', inst: 'Guitarra', name: 'Drop D', strings: [38, 45, 50, 55, 59, 64] },
    { id: 'half-down', inst: 'Guitarra', name: 'Medio tono abajo', strings: [39, 44, 49, 54, 58, 63] },
    { id: 'full-down', inst: 'Guitarra', name: 'Un tono abajo', strings: [38, 43, 48, 53, 57, 62] },
    { id: 'dadgad', inst: 'Guitarra', name: 'DADGAD', strings: [38, 45, 50, 55, 57, 62] },
    { id: 'open-g', inst: 'Guitarra', name: 'Sol abierto', strings: [38, 43, 50, 55, 59, 62] },
    { id: 'open-d', inst: 'Guitarra', name: 'Re abierto', strings: [38, 45, 50, 54, 57, 62] },
    { id: 'bass', inst: 'Bajo', name: 'Bajo de 4 cuerdas', strings: [28, 33, 38, 43], minFreq: 28 },
    { id: 'ukulele', inst: 'Ukelele', name: 'Ukelele (Sol Do Mi La)', strings: [67, 60, 64, 69] },
    { id: 'chromatic', inst: 'Cromático', name: 'Cromático', strings: [] }
  ];
  function tuningById(id) { for (var i = 0; i < TUNINGS.length; i++) if (TUNINGS[i].id === id) return TUNINGS[i]; return TUNINGS[0]; }

  // Cuerda objetivo mas cercana (en semitonos) a una frecuencia.
  function nearestString(freq, strings, a4) {
    if (!strings.length) return -1;
    var m = freqToMidi(freq, a4), best = 0, bd = Infinity;
    for (var i = 0; i < strings.length; i++) { var d = Math.abs(strings[i] - m); if (d < bd) { bd = d; best = i; } }
    return best;
  }

  // Desvio en cents respecto de una nota objetivo.
  function centsFrom(freq, midi, a4) { return (freqToMidi(freq, a4) - midi) * 100; }

  /* ---------- deteccion de tono ---------- */
  function rms(buf) {
    var s = 0;
    for (var i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  function detect(buf, sampleRate, opts) {
    opts = opts || {};
    var minF = opts.minFreq || 60, maxF = opts.maxFreq || 1500;
    var gate = opts.gate == null ? 0.01 : opts.gate;
    var n = buf.length;
    if (rms(buf) < gate) return null;
    var tauMin = Math.max(2, Math.floor(sampleRate / maxF));
    var tauMax = Math.min(Math.floor(sampleRate / minF), (n >> 1));
    if (tauMax <= tauMin + 2) return null;

    // NSDF(tau) = 2 * sum(x[i] x[i+tau]) / sum(x[i]^2 + x[i+tau]^2)
    var nsdf = new Float32Array(tauMax + 2);
    var w = n - tauMax; // ventana fija: todos los retardos usan las mismas muestras
    for (var tau = 0; tau <= tauMax + 1 && tau + w <= n; tau++) {
      var acf = 0, m = 0;
      for (var i = 0; i < w; i++) { var a = buf[i], b = buf[i + tau]; acf += a * b; m += a * a + b * b; }
      nsdf[tau] = m > 0 ? 2 * acf / m : 0;
    }
    // Maximos locales: el primero por encima de k * el mayor (evita errores de octava).
    var peaks = [];
    var pos = false;
    var cur = -1;
    for (var t = 1; t < tauMax; t++) {
      if (nsdf[t - 1] < 0 && nsdf[t] >= 0) { pos = true; cur = -1; }
      else if (nsdf[t - 1] >= 0 && nsdf[t] < 0) { if (pos && cur > 0) peaks.push(cur); pos = false; cur = -1; }
      if (pos && t >= tauMin && nsdf[t] > nsdf[t - 1] && nsdf[t] >= nsdf[t + 1] && (cur < 0 || nsdf[t] > nsdf[cur])) cur = t;
    }
    if (pos && cur > 0) peaks.push(cur);
    if (!peaks.length) return null;
    var high = 0;
    peaks.forEach(function (p) { if (nsdf[p] > high) high = nsdf[p]; });
    if (high < (opts.clarity == null ? 0.8 : opts.clarity)) return null;
    var pick = -1;
    for (var k = 0; k < peaks.length; k++) if (nsdf[peaks[k]] >= 0.9 * high) { pick = peaks[k]; break; }
    if (pick < 0) return null;
    // Interpolacion parabolica
    var y0 = nsdf[pick - 1], y1 = nsdf[pick], y2 = nsdf[pick + 1];
    var den = y0 - 2 * y1 + y2;
    var shift = den !== 0 ? 0.5 * (y0 - y2) / den : 0;
    if (!isFinite(shift) || Math.abs(shift) > 1) shift = 0;
    var period = pick + shift;
    return { freq: sampleRate / period, clarity: y1 };
  }

  // Suavizado en el dominio logaritmico (octavas): estable y simetrico en cents.
  function smooth(prev, next, alpha) {
    if (prev == null) return next;
    return Math.pow(2, Math.log(prev) / Math.LN2 * (1 - alpha) + Math.log(next) / Math.LN2 * alpha);
  }

  return {
    detect: detect, rms: rms, smooth: smooth,
    midiToFreq: midiToFreq, freqToMidi: freqToMidi, noteName: noteName, octave: octave, label: label,
    toneProfile: toneProfile, nearest: nearest, nearestString: nearestString, centsFrom: centsFrom, clampA4: clampA4,
    TUNINGS: TUNINGS, tuningById: tuningById, ES: ES, EN: EN
  };
});
