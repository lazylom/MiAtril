/* SPDX-License-Identifier: GPL-3.0-or-later */
/*
 * tab.js - modelo de la grilla del editor de tablaturas (sin DOM, sin red).
 * Funciona en node y en el navegador (global TabEdit).
 *
 * Grilla: { labels: ['e','B','G','D','A','E'], lead: 2, cols: [ { cells: ['0','','2','','',''], pad: 2 } | { bar: true, pad: 2 } ] }
 *   La fila 0 es la cuerda mas aguda (como se escribe en una tablatura). pad = guiones despues de la columna.
 * serialize(grid) -> filas ASCII;  parse(rows) -> grilla  (ida y vuelta exacta para lo que genera serialize).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TabEdit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TUNINGS = [
    { id: 'guitar', name: 'Guitarra', labels: ['e', 'B', 'G', 'D', 'A', 'E'] },
    { id: 'dropd', name: 'Guitarra Drop D', labels: ['e', 'B', 'G', 'D', 'A', 'D'] },
    { id: 'bass', name: 'Bajo de 4 cuerdas', labels: ['G', 'D', 'A', 'E'] },
    { id: 'ukulele', name: 'Ukelele', labels: ['A', 'E', 'C', 'G'] }
  ];
  function tuningById(id) { for (var i = 0; i < TUNINGS.length; i++) if (TUNINGS[i].id === id) return TUNINGS[i]; return TUNINGS[0]; }
  function defaultLabels(n) { for (var i = 0; i < TUNINGS.length; i++) if (TUNINGS[i].labels.length === n) return TUNINGS[i].labels.slice(); return TUNINGS[0].labels.slice(0, Math.max(1, n)); }

  var KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'x', 'h', 'p', '/', '\\', 'b', '~', '(', ')'];
  var MAX_FRET = 24;

  function dashes(n) { return new Array(Math.max(0, n) + 1).join('-'); }
  function emptyCol(n, pad) { var c = []; for (var i = 0; i < n; i++) c.push(''); return { cells: c, pad: pad == null ? 2 : pad }; }

  function empty(tuningId, measures) {
    var t = tuningById(tuningId), n = t.labels.length, cols = [];
    for (var m = 0; m < (measures || 1); m++) {
      for (var i = 0; i < 4; i++) cols.push(emptyCol(n));
      cols.push({ bar: true, pad: 2 });
    }
    // La ultima barra no necesita guiones despues.
    cols[cols.length - 1].pad = 0;
    return { labels: t.labels.slice(), lead: 2, cols: cols };
  }

  function colWidth(c) { var w = 1; if (c.bar) return 1; c.cells.forEach(function (x) { if (x.length > w) w = x.length; }); return w; }

  function serialize(g) {
    return g.labels.map(function (lab, r) {
      var s = lab + '|' + dashes(g.lead);
      g.cols.forEach(function (c) {
        if (c.bar) s += '|' + dashes(c.pad);
        else { var cell = c.cells[r] || ''; s += cell + dashes(colWidth(c) - cell.length) + dashes(c.pad); }
      });
      return s;
    });
  }

  var ROW = /^\s*([A-Ga-g][#b]?)?\s?([|:])(.*)$/;
  function parse(rows) {
    rows = (rows || []).filter(function (r) { return String(r).trim(); });
    if (rows.length < 2 || rows.length > 8) return null;
    var labels = [], body = [], i, m;
    for (i = 0; i < rows.length; i++) {
      m = ROW.exec(rows[i]);
      if (!m) return null;
      labels.push(m[1] || '');
      body.push(m[3].replace(/\s+$/, ''));
    }
    var def = defaultLabels(rows.length);
    labels = labels.map(function (l, k) { return l || def[k] || ''; });
    var L = 0;
    body.forEach(function (b) { if (b.length > L) L = b.length; });
    body = body.map(function (b) { return b + dashes(L - b.length); });
    function at(p) { return body.map(function (b) { return b.charAt(p); }); }
    function isDash(p) { return at(p).every(function (ch) { return ch === '-'; }); }
    function isBar(p) { return at(p).every(function (ch) { return ch === '|'; }); }
    var p = 0, lead = 0, cols = [];
    while (p < L && isDash(p)) { lead++; p++; }
    while (p < L) {
      var col;
      if (isBar(p)) { col = { bar: true, pad: 0 }; p++; }
      else {
        var a = p;
        while (p < L && !isDash(p) && !isBar(p)) p++;
        col = { cells: body.map(function (b) { return b.slice(a, p).replace(/^-+/, '').replace(/-+$/, ''); }), pad: 0 };
      }
      var q = p;
      while (p < L && isDash(p)) p++;
      col.pad = p - q;
      cols.push(col);
    }
    if (!cols.length) return null;
    return { labels: labels, lead: lead, cols: cols };
  }

  function clone(g) { return JSON.parse(JSON.stringify(g)); }

  // Aplica una tecla del teclado a la celda (r, c). Devuelve una grilla nueva.
  function typeKey(g, r, c, key) {
    var n = clone(g), col = n.cols[c];
    if (!col || col.bar) return n;
    var cur = col.cells[r] || '';
    if (key === 'DEL') { col.cells[r] = cur.slice(0, -1); return n; }
    if (key === 'CLEAR') { col.cells[r] = ''; return n; }
    if (/^\d$/.test(key)) {
      // Dos cifras seguidas forman un traste (1 y 2 = 12), hasta el 24; despues de una tecnica (5h) se agrega al lado.
      if (cur === '' || cur === 'x') col.cells[r] = key;
      else if (/\d$/.test(cur)) {
        var tail = /\d+$/.exec(cur)[0], head = cur.slice(0, cur.length - tail.length);
        col.cells[r] = (tail.length === 1 && +(tail + key) <= MAX_FRET) ? head + tail + key : head + key;
      } else col.cells[r] = cur + key;
      if (col.cells[r].length > 8) col.cells[r] = col.cells[r].slice(0, 8);
      return n;
    }
    if (KEYS.indexOf(key) < 0) return n;
    if (key === 'x') { col.cells[r] = 'x'; return n; }
    col.cells[r] = cur + key; // tecnica o parentesis despues del numero
    if (col.cells[r].length > 6) col.cells[r] = col.cells[r].slice(0, 6);
    return n;
  }
  function addColumn(g, after) {
    var n = clone(g), idx = Math.max(-1, Math.min(n.cols.length - 1, after));
    n.cols.splice(idx + 1, 0, emptyCol(n.labels.length));
    return { grid: n, index: idx + 1 };
  }
  function addBar(g, after) {
    var n = clone(g), idx = Math.max(-1, Math.min(n.cols.length - 1, after));
    n.cols.splice(idx + 1, 0, { bar: true, pad: 2 });
    return { grid: n, index: idx + 1 };
  }
  function removeColumn(g, c) {
    var n = clone(g);
    if (n.cols.length <= 1) return { grid: n, index: 0 };
    n.cols.splice(c, 1);
    return { grid: n, index: Math.max(0, Math.min(c, n.cols.length - 1)) };
  }
  // Duplica el compas (columnas entre barras) que contiene la columna c, justo despues de el.
  function duplicateMeasure(g, c) {
    var n = clone(g), a = c, b = c;
    while (a > 0 && !n.cols[a - 1].bar) a--;
    while (b < n.cols.length - 1 && !n.cols[b].bar) b++;
    var end = b + 1; // incluye la barra de cierre
    var copy = clone({ cols: n.cols.slice(a, end) }).cols;
    if (!n.cols[end - 1].bar) copy.push({ bar: true, pad: 2 });
    if (n.cols[end - 1] && n.cols[end - 1].bar && n.cols[end - 1].pad === 0) n.cols[end - 1].pad = 2;
    n.cols.splice.apply(n.cols, [end, 0].concat(copy));
    return { grid: n, index: end };
  }
  function setTuning(g, tuningId) {
    var t = tuningById(tuningId), n = clone(g), k = t.labels.length;
    n.labels = t.labels.slice();
    n.cols.forEach(function (c) {
      if (c.bar) return;
      var cells = c.cells.slice(0, k);
      while (cells.length < k) cells.push('');
      c.cells = cells;
    });
    return n;
  }
  function tuningOf(g) {
    for (var i = 0; i < TUNINGS.length; i++) if (TUNINGS[i].labels.join('') === g.labels.join('')) return TUNINGS[i].id;
    return null;
  }

  return {
    TUNINGS: TUNINGS, KEYS: KEYS, tuningById: tuningById, empty: empty, serialize: serialize, parse: parse,
    typeKey: typeKey, addColumn: addColumn, addBar: addBar, removeColumn: removeColumn,
    duplicateMeasure: duplicateMeasure, setTuning: setTuning, tuningOf: tuningOf, colWidth: colWidth
  };
});
