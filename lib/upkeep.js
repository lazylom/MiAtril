/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Mantenimiento: comparacion de versiones y aviso de respaldo. Logica pura, sin DOM ni red. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Upkeep = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var DAY = 86400000;
  // "v1.2.3", "1.2", "1.2.3-dev" -> [1, 2, 3] (null si no parece una version)
  function parse(v) {
    var m = /^\s*v?(\d{1,6})(?:\.(\d{1,6}))?(?:\.(\d{1,6}))?(?:[-+].*)?\s*$/.exec(String(v == null ? '' : v));
    return m ? [+m[1], +(m[2] || 0), +(m[3] || 0)] : null;
  }
  function compare(a, b) {
    var x = parse(a), y = parse(b);
    if (!x || !y) return null;
    for (var i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  }
  function isNewer(latest, current) { return compare(latest, current) === 1; }
  // Cuando conviene recordar el respaldo: hay canciones suficientes, pasaron 30 dias del ultimo (o nunca hubo) y no se pospuso.
  function backupDue(now, last, snoozeUntil, songCount) {
    if (!(songCount >= 3)) return { due: false };
    if (snoozeUntil && now < snoozeUntil) return { due: false };
    if (!last) return { due: true, never: true, days: null };
    var days = Math.floor((now - last) / DAY);
    return days >= 30 ? { due: true, never: false, days: days } : { due: false };
  }
  return { DAY: DAY, parse: parse, compare: compare, isNewer: isNewer, backupDue: backupDue };
});
