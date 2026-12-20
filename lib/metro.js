/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Metronomo: calculos puros (sin DOM ni audio). El sonido y la pantalla viven en app.src.html. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Metro = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var MIN = 30, MAX = 240;
  // Compases. "accents" marca cada pulso: 2 = fuerte, 1 = medio, 0 = normal.
  var SIGNATURES = [
    { id: '4/4', label: '4/4', accents: [2, 0, 0, 0] },
    { id: '3/4', label: '3/4', accents: [2, 0, 0] },
    { id: '2/4', label: '2/4', accents: [2, 0] },
    { id: '6/8', label: '6/8', accents: [2, 0, 0, 1, 0, 0] },
    { id: '5/4', label: '5/4', accents: [2, 0, 0, 1, 0] }
  ];
  var NAMES = [[40, 'Largo'], [60, 'Larghetto'], [66, 'Adagio'], [76, 'Andante'], [108, 'Moderato'], [120, 'Allegro moderato'], [156, 'Allegro'], [176, 'Vivace'], [201, 'Presto'], [Infinity, 'Prestissimo']];
  function clampBpm(b) { b = Math.round(+b); if (!isFinite(b)) return 100; return Math.min(MAX, Math.max(MIN, b)); }
  function tempoName(b) { b = clampBpm(b); for (var i = 0; i < NAMES.length; i++) if (b < NAMES[i][0]) return NAMES[i][1]; return 'Prestissimo'; }
  function signatureById(id) { for (var i = 0; i < SIGNATURES.length; i++) if (SIGNATURES[i].id === id) return SIGNATURES[i]; return SIGNATURES[0]; }
  // Tap tempo: promedio de los ultimos intervalos. Una pausa de mas de 2 s empieza de nuevo.
  function tapBpm(times) {
    var t = (times || []).filter(function (x) { return isFinite(x); });
    var run = [];
    for (var i = t.length - 1; i >= 0; i--) { if (run.length && run[0] - t[i] > 2000) break; run.unshift(t[i]); }
    run = run.slice(-6);
    if (run.length < 2) return null;
    var sum = 0; for (var j = 1; j < run.length; j++) sum += run[j] - run[j - 1];
    var avg = sum / (run.length - 1);
    return avg > 0 ? clampBpm(60000 / avg) : null;
  }
  // Intervalo entre pulsos en segundos. En 6/8 el pulso del tempo es la corchea.
  function beatSeconds(bpm) { return 60 / clampBpm(bpm); }
  return { MIN: MIN, MAX: MAX, SIGNATURES: SIGNATURES, clampBpm: clampBpm, tempoName: tempoName, signatureById: signatureById, tapBpm: tapBpm, beatSeconds: beatSeconds };
});
