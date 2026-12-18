/* SPDX-License-Identifier: GPL-3.0-or-later */
/*
 * diagrams.js - digitaciones de guitarra (sin DOM, sin red).
 * Funciona en node y en el navegador (global ChordDiagrams).
 *
 * voicings(raiz, sufijo) -> { quality, exact, list: [ { frets[6], fingers[6]|null, kind, label } ] }
 *   frets: de la 6a a la 1a cuerda; -1 = no se toca, 0 = al aire.
 * layout(voicing) -> primitivas geometricas (viewBox 100x120) que usan el SVG y el PDF.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChordDiagrams = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TUNING = [4, 9, 2, 7, 11, 4]; // Mi La Re Sol Si Mi
  var X = -1;

  function mod(n) { return ((n % 12) + 12) % 12; }

  // Intervalos de cada tipo de acorde (para verificar y para describir).
  var TONES = {
    maj: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
    sus4: [0, 5, 7], sus2: [0, 2, 7], dim: [0, 3, 6], aug: [0, 4, 8], '6': [0, 4, 7, 9],
    m6: [0, 3, 7, 9], '9': [0, 4, 7, 10, 2], add9: [0, 4, 7, 2], m7b5: [0, 3, 6, 10], '5': [0, 7]
  };

  // Formas con cejilla: frets relativos al traste b de la cejilla.
  // Forma de Mi: la fundamental esta en la 6a cuerda. Forma de La: en la 5a (6a muda).
  var E_SHAPE = {
    maj: { f: [0, 2, 2, 1, 0, 0], fi: [1, 3, 4, 2, 1, 1] },
    m: { f: [0, 2, 2, 0, 0, 0], fi: [1, 3, 4, 1, 1, 1] },
    '7': { f: [0, 2, 0, 1, 0, 0], fi: [1, 3, 1, 2, 1, 1] },
    m7: { f: [0, 2, 0, 0, 0, 0], fi: [1, 3, 1, 1, 1, 1] },
    maj7: { f: [0, 2, 1, 1, 0, 0] },
    sus4: { f: [0, 2, 2, 2, 0, 0] },
    '6': { f: [0, 2, 2, 1, 2, 0] },
    m6: { f: [0, 2, 2, 0, 2, 0] },
    '9': { f: [0, 2, 0, 1, 0, 2] },
    add9: { f: [0, 2, 2, 1, 0, 2] },
    m7b5: { f: [0, 1, 0, 0, 3, 0] },
    '5': { f: [0, 2, 2, X, X, X], fi: [1, 3, 4, 0, 0, 0] },
    aug: { f: [0, 3, 2, 1, 1, 0] }
  };
  var A_SHAPE = {
    maj: { f: [X, 0, 2, 2, 2, 0], fi: [0, 1, 3, 3, 3, 1] },
    m: { f: [X, 0, 2, 2, 1, 0], fi: [0, 1, 3, 4, 2, 1] },
    '7': { f: [X, 0, 2, 0, 2, 0], fi: [0, 1, 3, 1, 4, 1] },
    m7: { f: [X, 0, 2, 0, 1, 0], fi: [0, 1, 3, 1, 2, 1] },
    maj7: { f: [X, 0, 2, 1, 2, 0] },
    sus4: { f: [X, 0, 2, 2, 3, 0] },
    sus2: { f: [X, 0, 2, 2, 0, 0] },
    dim: { f: [X, 0, 1, 2, 1, X], fi: [0, 1, 2, 4, 3, 0] },
    aug: { f: [X, 0, 3, 2, 2, 1] },
    '6': { f: [X, 0, 2, 2, 2, 2] },
    m6: { f: [X, 0, 2, 2, 1, 2] },
    '9': { f: [X, 0, 2, 4, 2, 3] },
    add9: { f: [X, 0, 2, 4, 2, 0] },
    m7b5: { f: [X, 0, 1, 0, 1, X] },
    '5': { f: [X, 0, 2, 2, X, X], fi: [0, 1, 3, 4, 0, 0] }
  };
  // Forma de Re (solo las 4 cuerdas agudas): la fundamental esta en la 4a cuerda.
  // Formas de Do y de Sol: offsets respecto del traste de la fundamental (null = cuerda muda).
  // Forma de Do: fundamental en la 5a cuerda. Forma de Sol: fundamental en la 6a.
  var C_SHAPE = {
    maj: { f: [null, 0, -1, -3, -2, -3], fi: [0, 4, 3, 1, 2, 1] },
    m: { f: [null, 0, -2, -3, -2, null], fi: [0, 3, 1, 0, 2, 0] },
    '7': { f: [null, 0, -1, 0, -2, null], fi: [0, 3, 2, 4, 1, 0] },
    maj7: { f: [null, 0, -1, -3, -3, -3] }
  };
  var G_SHAPE = {
    maj: { f: [0, -1, -3, -3, -3, 0], fi: [3, 2, 1, 1, 1, 4] },
    '7': { f: [0, -1, -3, -3, -3, -2], fi: [4, 3, 1, 1, 1, 2] }
  };
  var D_SHAPE = {
    maj: { f: [X, X, 0, 2, 3, 2], fi: [0, 0, 1, 2, 4, 3] },
    m: { f: [X, X, 0, 2, 3, 1], fi: [0, 0, 1, 3, 4, 2] },
    '7': { f: [X, X, 0, 2, 1, 2], fi: [0, 0, 1, 3, 2, 4] },
    m7: { f: [X, X, 0, 2, 1, 1], fi: [0, 0, 1, 3, 2, 2] },
    maj7: { f: [X, X, 0, 2, 2, 2], fi: [0, 0, 1, 2, 3, 4] },
    sus2: { f: [X, X, 0, 2, 3, 0] },
    sus4: { f: [X, X, 0, 2, 3, 3] },
    dim: { f: [X, X, 0, 1, 3, 1] }
  };

  // Posiciones abiertas clasicas: clave "raiz:tipo" (Do = 0).
  var OPEN = {
    '0:maj': [{ f: [X, 3, 2, 0, 1, 0], fi: [0, 3, 2, 0, 1, 0] }, { f: [X, 3, 2, 0, 1, X], fi: [0, 3, 2, 0, 1, 0], l: 'Versión fácil (4 cuerdas)' }],
    '9:maj': [{ f: [X, 0, 2, 2, 2, 0], fi: [0, 0, 1, 2, 3, 0] }, { f: [X, 0, 2, 2, 2, X], fi: [0, 0, 2, 1, 3, 0], l: 'Versión fácil (5 cuerdas)' }],
    '7:maj': [{ f: [3, 2, 0, 0, 0, 3], fi: [3, 2, 0, 0, 0, 4] }, { f: [3, 2, 0, 0, 3, 3], fi: [2, 1, 0, 0, 3, 4], l: 'Con 4 dedos' }],
    '4:maj': [{ f: [0, 2, 2, 1, 0, 0], fi: [0, 2, 3, 1, 0, 0] }],
    '2:maj': [{ f: [X, X, 0, 2, 3, 2], fi: [0, 0, 0, 1, 3, 2] }],
    '5:maj': [{ f: [X, X, 3, 2, 1, 1], fi: [0, 0, 4, 3, 1, 1], l: 'Versión fácil (4 cuerdas)', late: 1 }],
    '9:m': [{ f: [X, 0, 2, 2, 1, 0], fi: [0, 0, 2, 3, 1, 0] }],
    '4:m': [{ f: [0, 2, 2, 0, 0, 0], fi: [0, 2, 3, 0, 0, 0] }],
    '2:m': [{ f: [X, X, 0, 2, 3, 1], fi: [0, 0, 0, 2, 3, 1] }],
    '0:7': [{ f: [X, 3, 2, 3, 1, 0], fi: [0, 3, 2, 4, 1, 0] }],
    '7:7': [{ f: [3, 2, 0, 0, 0, 1], fi: [3, 2, 0, 0, 0, 1] }, { f: [3, 2, 3, 0, 0, 1], fi: [3, 2, 4, 0, 0, 1], l: 'Variante abierta' }],
    '2:7': [{ f: [X, X, 0, 2, 1, 2], fi: [0, 0, 0, 2, 1, 3] }],
    '9:7': [{ f: [X, 0, 2, 0, 2, 0], fi: [0, 0, 2, 0, 3, 0] }, { f: [X, 0, 2, 2, 2, 3], fi: [0, 0, 1, 1, 1, 2], l: 'Variante abierta' }],
    '4:7': [{ f: [0, 2, 0, 1, 0, 0], fi: [0, 2, 0, 1, 0, 0] }, { f: [0, 2, 2, 1, 3, 0], fi: [0, 2, 3, 1, 4, 0], l: 'Variante abierta' }],
    '11:7': [{ f: [X, 2, 1, 2, 0, 2], fi: [0, 2, 1, 3, 0, 4] }],
    '9:m7': [{ f: [X, 0, 2, 0, 1, 0], fi: [0, 0, 2, 0, 1, 0] }, { f: [X, 0, 2, 2, 1, 3], fi: [0, 0, 2, 3, 1, 4], l: 'Variante abierta' }],
    '4:m7': [{ f: [0, 2, 0, 0, 0, 0], fi: [0, 2, 0, 0, 0, 0] }, { f: [0, 2, 2, 0, 3, 3], fi: [0, 1, 2, 0, 3, 4], l: 'Variante abierta' }],
    '2:m7': [{ f: [X, X, 0, 2, 1, 1], fi: [0, 0, 0, 2, 1, 1] }],
    '0:maj7': [{ f: [X, 3, 2, 0, 0, 0], fi: [0, 3, 2, 0, 0, 0] }],
    '5:maj7': [{ f: [X, X, 3, 2, 1, 0], fi: [0, 0, 3, 2, 1, 0] }],
    '9:maj7': [{ f: [X, 0, 2, 1, 2, 0], fi: [0, 0, 2, 1, 3, 0] }],
    '2:maj7': [{ f: [X, X, 0, 2, 2, 2], fi: [0, 0, 0, 1, 1, 1] }],
    '4:maj7': [{ f: [0, 2, 1, 1, 0, 0], fi: [0, 2, 1, 1, 0, 0] }],
    '9:sus2': [{ f: [X, 0, 2, 2, 0, 0], fi: [0, 0, 1, 2, 0, 0] }],
    '9:sus4': [{ f: [X, 0, 2, 2, 3, 0], fi: [0, 0, 1, 2, 3, 0] }],
    '2:sus2': [{ f: [X, X, 0, 2, 3, 0], fi: [0, 0, 0, 1, 3, 0] }],
    '2:sus4': [{ f: [X, X, 0, 2, 3, 3], fi: [0, 0, 0, 1, 3, 4] }],
    '4:sus4': [{ f: [0, 2, 2, 2, 0, 0], fi: [0, 2, 3, 4, 0, 0] }],
    '7:sus2': [{ f: [3, 0, 0, 0, 3, 3], fi: [1, 0, 0, 0, 3, 4] }],
    '7:sus4': [{ f: [3, 3, 0, 0, 1, 3], fi: [2, 3, 0, 0, 1, 4] }],
    '0:add9': [{ f: [X, 3, 2, 0, 3, 0], fi: [0, 3, 2, 0, 4, 0] }],
    '7:add9': [{ f: [3, 2, 0, 2, 0, 3], fi: [2, 1, 0, 3, 0, 4] }]
  };

  var SUFFIX_MAP = {
    '': 'maj', m: 'm', min: 'm', '-': 'm', '7': '7', m7: 'm7', min7: 'm7', '-7': 'm7', maj7: 'maj7', M7: 'maj7',
    '7M': 'maj7', Maj7: 'maj7', sus4: 'sus4', sus: 'sus4', sus2: 'sus2', dim: 'dim', dim7: 'dim', 'º': 'dim',
    '°': 'dim', aug: 'aug', '+': 'aug', '6': '6', m6: 'm6', '9': '9', '5': '5', add9: 'add9', m7b5: 'm7b5', 'm7-5': 'm7b5'
  };

  function qualityOf(suffix) {
    var s = String(suffix || '').replace(/[()]/g, '');
    if (Object.prototype.hasOwnProperty.call(SUFFIX_MAP, s)) return { q: SUFFIX_MAP[s], exact: true };
    var minor = /^(m(?!aj)|min|-)/.test(s);
    if (/maj|M\d|7M/.test(s)) return { q: 'maj7', exact: false };
    if (/sus2/.test(s)) return { q: 'sus2', exact: false };
    if (/sus/.test(s)) return { q: 'sus4', exact: false };
    if (/dim|º|°/.test(s)) return { q: 'dim', exact: false };
    if (/aug|\+/.test(s)) return { q: 'aug', exact: false };
    if (minor) return { q: /\d/.test(s) ? 'm7' : 'm', exact: false };
    if (/\d/.test(s)) return { q: '7', exact: false };
    return { q: 'maj', exact: false };
  }

  function maxFret(f) { return Math.max.apply(null, f.concat([0])); }

  function make(frets, fingers, kind, label) {
    return { frets: frets, fingers: fingers && fingers.some(function (x) { return x > 0; }) ? fingers : null, kind: kind, label: label };
  }

  function shift(f, base) { return f.map(function (v) { return v < 0 ? X : v + base; }); }

  var MAX_VOICINGS = 8;
  function voicings(root, suffix) {
    root = mod(root);
    var qi = qualityOf(suffix);
    var q = qi.q;
    var list = [];
    var late = [];
    (OPEN[root + ':' + q] || []).forEach(function (o) { (o.late ? late : list).push(make(o.f.slice(), o.fi, 'open', o.l || 'Posición abierta')); });
    var other = [];
    function addShape(tab, base, kindName, formName) {
      var sh = tab[q];
      if (!sh) return;
      other.push(make(shift(sh.f, base), sh.fi, base === 0 ? 'open' : kindName,
        base === 0 ? 'Posición abierta' : 'Cejilla en el traste ' + base + ' (forma de ' + formName + ')'));
    }
    addShape(E_SHAPE, mod(root - 4), 'E', 'Mi');
    addShape(A_SHAPE, mod(root - 9), 'A', 'La');
    function addRel(tab, rf, name) {
      var sh = tab[q];
      if (!sh) return;
      if (rf < 3) rf += 12;
      other.push(make(sh.f.map(function (v) { return v === null ? X : v + rf; }), sh.fi, 'C',
        'Forma de ' + name + ', fundamental en el traste ' + rf));
    }
    addRel(C_SHAPE, mod(root - 9), 'Do');
    addRel(G_SHAPE, mod(root - 4), 'Sol');
    var dsh = D_SHAPE[q];
    if (dsh) {
      var bd = mod(root - 2);
      other.push(make(shift(dsh.f, bd), dsh.fi, bd === 0 ? 'open' : 'D',
        bd === 0 ? 'Posición abierta' : 'Cuatro cuerdas agudas, traste ' + bd + ' (forma de Re)'));
    }
    other.sort(function (x, y) { return maxFret(x.frets) - maxFret(y.frets); });
    var seen = {};
    var out = [];
    list.concat(other, late).forEach(function (v) {
      var k = v.frets.join(',');
      if (seen[k]) return;
      seen[k] = 1;
      out.push(v);
    });
    // Se descartan las posiciones demasiado altas si hay otra mas comoda.
    var low = out.filter(function (v) { return maxFret(v.frets) <= 12; });
    if (low.length) out = low;
    return { quality: q, exact: qi.exact, list: out.slice(0, MAX_VOICINGS) };
  }

  // Notas (0-11) que suenan en una digitacion, de grave a agudo.
  function sounding(v) {
    var out = [];
    for (var i = 0; i < 6; i++) if (v.frets[i] >= 0) out.push(mod(TUNING[i] + v.frets[i]));
    return out;
  }

  function describe(v) {
    return v.frets.map(function (f) { return f < 0 ? 'x' : String(f); }).join(' ');
  }

  /* ---------- geometria compartida (viewBox 100 x 120) ---------- */
  function layout(v) {
    var fr = v.frets;
    var pos = fr.filter(function (f) { return f > 0; });
    var minP = pos.length ? Math.min.apply(null, pos) : 1;
    var maxF = pos.length ? Math.max.apply(null, pos) : 0;
    var base = maxF <= 5 ? 1 : minP;
    var NF = 5, X0 = 18, DX = 14, Y0 = 24, DY = 18;
    var out = { base: base, vb: { w: 100, h: 120 }, strings: [], frets: [], dots: [], barres: [], markers: [], baseLabel: null, x0: X0, y0: Y0, dx: DX, dy: DY };
    for (var i = 0; i < 6; i++) out.strings.push({ x: X0 + DX * i, y1: Y0, y2: Y0 + DY * NF });
    for (var j = 0; j <= NF; j++) out.frets.push({ y: Y0 + DY * j, x1: X0, x2: X0 + DX * 5, nut: j === 0 && base === 1 });
    for (var s = 0; s < 6; s++) {
      if (fr[s] < 0) out.markers.push({ x: X0 + DX * s, y: 12, type: 'x' });
      else if (fr[s] === 0) out.markers.push({ x: X0 + DX * s, y: 12, type: 'o' });
    }
    if (base > 1) out.baseLabel = { x: 2, y: Y0 + DY / 2 + 3, text: String(base) };

    // cejillas
    var barreAt = {}; // fret -> {from,to}
    function isBarre(fret, idxs) {
      if (idxs.length < 2) return null;
      var from = Math.min.apply(null, idxs), to = Math.max.apply(null, idxs);
      for (var k = from; k <= to; k++) if (fr[k] < fret) return null;
      return { from: from, to: to };
    }
    if (v.fingers) {
      for (var f = 1; f <= 4; f++) {
        var idx = [];
        for (var t = 0; t < 6; t++) if (v.fingers[t] === f && fr[t] > 0) idx.push(t);
        if (idx.length >= 2 && idx.every(function (t) { return fr[t] === fr[idx[0]]; })) {
          var b = isBarre(fr[idx[0]], idx);
          if (b) barreAt[fr[idx[0]]] = { from: b.from, to: b.to, finger: f };
        }
      }
    } else if (pos.length) {
      var low = [];
      for (var u = 0; u < 6; u++) if (fr[u] === minP) low.push(u);
      if (low.length >= 3) { var b2 = isBarre(minP, low); if (b2) barreAt[minP] = { from: b2.from, to: b2.to, finger: 0 }; }
    }
    Object.keys(barreAt).forEach(function (k) {
      var fret = +k, bb = barreAt[k];
      out.barres.push({ x1: X0 + DX * bb.from, x2: X0 + DX * bb.to, y: Y0 + DY * (fret - base) + DY / 2, finger: bb.finger });
    });
    for (var n = 0; n < 6; n++) {
      if (fr[n] <= 0) continue;
      var br = barreAt[fr[n]];
      if (br && n >= br.from && n <= br.to) continue;
      out.dots.push({ x: X0 + DX * n, y: Y0 + DY * (fr[n] - base) + DY / 2, r: 6.2, finger: v.fingers ? v.fingers[n] : 0 });
    }
    return out;
  }

  // SVG inline (solo numeros y digitos: no lleva texto de la persona).
  function svg(v, width) {
    var L = layout(v);
    var s = '<svg class="dg" viewBox="0 0 ' + L.vb.w + ' ' + L.vb.h + '" width="' + width + '" role="img" aria-label="Digitación ' + describe(v) + '" xmlns="http://www.w3.org/2000/svg">';
    L.frets.forEach(function (f) { s += '<line class="dg-l' + (f.nut ? ' dg-nut' : '') + '" x1="' + f.x1 + '" y1="' + f.y + '" x2="' + f.x2 + '" y2="' + f.y + '"/>'; });
    L.strings.forEach(function (c) { s += '<line class="dg-l" x1="' + c.x + '" y1="' + c.y1 + '" x2="' + c.x + '" y2="' + c.y2 + '"/>'; });
    L.markers.forEach(function (m) {
      if (m.type === 'o') s += '<circle class="dg-o" cx="' + m.x + '" cy="' + (m.y - 1) + '" r="3.4"/>';
      else s += '<path class="dg-x" d="M' + (m.x - 3) + ' ' + (m.y - 4) + 'l6 6m0-6l-6 6"/>';
    });
    L.barres.forEach(function (b) {
      s += '<line class="dg-bar" x1="' + b.x1 + '" y1="' + b.y + '" x2="' + b.x2 + '" y2="' + b.y + '"/>';
      if (b.finger) s += '<text class="dg-f" x="' + b.x1 + '" y="' + (b.y + 3.2) + '" text-anchor="middle">' + b.finger + '</text>';
    });
    L.dots.forEach(function (d) {
      s += '<circle class="dg-d" cx="' + d.x + '" cy="' + d.y + '" r="' + d.r + '"/>';
      if (d.finger) s += '<text class="dg-f" x="' + d.x + '" y="' + (d.y + 3.2) + '" text-anchor="middle">' + d.finger + '</text>';
    });
    if (L.baseLabel) s += '<text class="dg-b" x="' + L.baseLabel.x + '" y="' + L.baseLabel.y + '">' + L.baseLabel.text + '</text>';
    return s + '</svg>';
  }

  return { voicings: voicings, layout: layout, svg: svg, sounding: sounding, describe: describe, qualityOf: qualityOf, TONES: TONES, TUNING: TUNING };
});
