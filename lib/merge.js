/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Combina TU letra con los acordes de una fuente que pegaste (acordes sobre la letra o ChordPro).
 * Logica pura, sin DOM ni red. Nunca inventa acordes: solo reubica los que trae la fuente. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./chords.js'));
  else root.Merge = factory(root.Chords);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  var SECTION = /^\s*[\[(]?\s*(intro|verso|estrofa|pre[- ]?estribillo|estribillo|coro|puente|solo|interludio|final|outro|bridge|chorus|verse)\b[^\n]{0,24}$/i;

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function words(s) { var n = norm(s); return n ? n.split(' ') : []; }
  function lev1(a, b) { // true si difieren en a lo sumo una letra
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
    return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
  }
  function sim(a, b) { // 0..1: palabras en comun, tolerando una letra de diferencia en las largas
    var wa = words(a), wb = words(b);
    if (!wa.length || !wb.length) return 0;
    var used = {}, hit = 0;
    wa.forEach(function (x) {
      for (var j = 0; j < wb.length; j++) {
        if (used[j]) continue;
        if (wb[j] === x || (x.length >= 4 && wb[j].length >= 4 && lev1(x, wb[j]))) { used[j] = 1; hit++; return; }
      }
    });
    return 2 * hit / (wa.length + wb.length);
  }

  // Una linea ChordPro con acordes entre corchetes -> {plain, chords:[{pos, t}]}
  function splitChords(line) {
    var plain = '', chords = [], re = /\[([^\]\n]*)\]/g, last = 0, m;
    while ((m = re.exec(line)) !== null) {
      plain += line.slice(last, m.index);
      chords.push({ pos: plain.length, t: m[1] });
      last = re.lastIndex;
    }
    plain += line.slice(last);
    return { plain: plain, chords: chords };
  }
  function wordSpans(text) { var out = [], re = /\S+/g, m; while ((m = re.exec(text)) !== null) out.push({ s: m.index, e: m.index + m[0].length }); return out; }
  // cada acorde -> {w: indice de palabra (n = al final), o: desplazamiento dentro de la palabra, t}
  function anchor(plain, chords) {
    var sp = wordSpans(plain);
    return chords.map(function (c) {
      for (var i = 0; i < sp.length; i++) {
        if (c.pos < sp[i].e) return { w: i, o: Math.max(0, c.pos - sp[i].s), t: c.t };
      }
      return { w: sp.length, o: 0, t: c.t };
    });
  }

  function classify(lines) {
    return lines.map(function (raw) {
      var line = raw.replace(/\s+$/, '');
      if (!line.trim()) return { k: 'blank', raw: '' };
      if (/^\s*\{[^}]*\}\s*$/.test(line)) {
        if (/^\s*\{\s*(title|t|artist|subtitle|st|key|capo|tempo|time|define)\s*:/i.test(line)) return { k: 'meta', raw: line.trim() };
        return { k: 'dir', raw: line.trim() };
      }
      var sc = splitChords(line);
      if (sc.chords.length && !sc.plain.trim()) return { k: 'chords', raw: line.trim() };
      if (SECTION.test(sc.plain) && !sc.chords.length) return { k: 'dir', raw: '{comment: ' + sc.plain.replace(/^[\s\[(]+|[\s\])]+$/g, '') + '}' };
      return { k: 'lyric', raw: line, plain: sc.plain, chords: sc.chords };
    });
  }

  // Alinea las lineas de letra del usuario (U) con las de la fuente (S). Devuelve pares [iU, iS] crecientes.
  function align(U, S) {
    var n = U.length, m = S.length;
    var sc = [];
    for (var i = 0; i < n; i++) { sc[i] = []; for (var j = 0; j < m; j++) sc[i][j] = sim(U[i], S[j].plain); }
    var TH = 0.34;
    var D = [], B = [];
    for (i = 0; i <= n; i++) { D[i] = []; B[i] = []; for (j = 0; j <= m; j++) { D[i][j] = 0; B[i][j] = 0; } }
    for (i = 1; i <= n; i++) for (j = 1; j <= m; j++) {
      var best = D[i - 1][j], b = 1; // 1 = salta linea de U, 2 = salta de S, 3 = empareja
      if (D[i][j - 1] > best) { best = D[i][j - 1]; b = 2; }
      if (sc[i - 1][j - 1] >= TH && D[i - 1][j - 1] + sc[i - 1][j - 1] > best) { best = D[i - 1][j - 1] + sc[i - 1][j - 1]; b = 3; }
      D[i][j] = best; B[i][j] = b;
    }
    var pairs = [];
    i = n; j = m;
    while (i > 0 && j > 0) {
      if (B[i][j] === 3) { pairs.unshift([i - 1, j - 1, sc[i - 1][j - 1]]); i--; j--; }
      else if (B[i][j] === 2) j--; else i--;
    }
    return pairs;
  }

  function place(userLine, srcLine) {
    var us = wordSpans(userLine), sa = anchor(srcLine.plain, srcLine.chords), n = wordSpans(srcLine.plain).length, m = us.length;
    if (!m || !sa.length) return { text: userLine, approx: false };
    var ins = {}, approx = n !== m;
    sa.forEach(function (c) {
      var w, off = 0;
      if (n === m) { w = c.w; off = c.o; }
      else { w = c.w >= n ? m : Math.min(m - 1, Math.round(c.w * m / n)); }
      if (w < m) {
        var len = us[w].e - us[w].s;
        off = Math.min(off, Math.max(0, len - 1));
      }
      var key = w < m ? us[w].s + off : userLine.length;
      (ins[key] = ins[key] || []).push(c.t);
    });
    // un acorde por posicion si es posible: si dos caen en la misma palabra, el segundo pasa a la siguiente libre
    var keys = Object.keys(ins).map(Number).sort(function (a, b) { return a - b; });
    var out = '', last = 0;
    keys.forEach(function (k) {
      out += userLine.slice(last, k) + ins[k].map(function (t) { return '[' + t + ']'; }).join('');
      last = k;
    });
    out += userLine.slice(last);
    return { text: out, approx: approx };
  }

  /* merge(userLyrics, source) -> { text, stats, warnings }
     source: texto de la pagina de acordes (acordes sobre la letra) o ChordPro. */
  function merge(userLyrics, source) {
    var warnings = [];
    var srcChordPro = C.looksLikeChordPro(source) ? String(source) : C.importPlain(source).chordpro;
    var S = classify(srcChordPro.replace(/\r\n?/g, '\n').split('\n'));
    var Ul = String(userLyrics || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n').map(function (l) { return l.replace(/\s+$/, ''); });
    var U = classify(Ul);
    var uIdx = [], sIdx = [];
    U.forEach(function (x, i) { if (x.k === 'lyric') uIdx.push(i); });
    S.forEach(function (x, i) { if (x.k === 'lyric') sIdx.push(i); });
    if (!sIdx.length) return { text: '', stats: { lines: uIdx.length, matched: 0, approx: 0, bare: uIdx.length }, warnings: ['No encontré letra con acordes en el texto pegado.'] };
    if (!uIdx.length) return { text: '', stats: { lines: 0, matched: 0, approx: 0, bare: 0 }, warnings: ['Falta tu letra.'] };
    var Uf = uIdx.map(function (i) { return U[i].raw; }), Sf = sIdx.map(function (i) { return S[i]; });
    var pairs = align(Uf, Sf), mode = 'texto';
    var total = pairs.reduce(function (a, p) { return a + p[2]; }, 0);
    var coverage = pairs.length / Uf.length, avg = pairs.length ? total / pairs.length : 0;
    if ((coverage < 0.6 || avg < 0.5) && Uf.length === Sf.length) { // letra adaptada: mismas lineas, otras palabras
      pairs = Uf.map(function (_, i) { return [i, i, sim(Uf[i], Sf[i].plain)]; });
      mode = 'posicion';
      warnings.push('Tu letra se parece poco a la de la fuente: puse los acordes por posición, línea por línea. Revisá que cada acorde caiga en la palabra correcta.');
    } else if (coverage < 0.6) {
      warnings.push('Solo ' + pairs.length + ' de ' + Uf.length + ' líneas de tu letra coinciden con la fuente. El resto quedó sin acordes.');
    }
    var uToS = {}; pairs.forEach(function (p) { uToS[p[0]] = p[1]; });
    var sToU = {}; pairs.forEach(function (p) { sToU[p[1]] = p[0]; });
    var out = [], stats = { lines: Uf.length, matched: 0, approx: 0, bare: 0, mode: mode };
    function push(line) { if (line === '' && (!out.length || out[out.length - 1] === '')) return; out.push(line); }
    var ui = 0; // proximo indice (en Uf) por emitir
    function emitU(k) {
      var line = Uf[k];
      if (uToS[k] !== undefined) {
        var r = place(line, Sf[uToS[k]]);
        stats.matched++; if (r.approx || mode === 'posicion') stats.approx++;
        push(r.text);
      } else { stats.bare++; push(line); }
    }
    // la estructura (secciones, lineas solo de acordes, blancos) viene de la fuente; la letra, de la persona
    var meta = S.filter(function (x) { return x.k === 'meta'; });
    var userMeta = U.filter(function (x) { return x.k === 'meta'; });
    (userMeta.length ? userMeta : meta).forEach(function (x) { out.push(x.raw); });
    if (out.length) out.push('');
    var sl = -1;
    S.forEach(function (x, i) {
      if (x.k === 'meta') return;
      if (x.k === 'lyric') {
        sl++;
        var u = sToU[sl];
        if (u === undefined) return; // la letra de la fuente que vos no tenés no se copia
        while (ui < u) { emitU(ui); ui++; } // tus lineas sin pareja que venian antes
        if (ui === u) { emitU(u); ui++; }
        return;
      }
      if (x.k === 'blank') push('');
      else push(x.raw);
    });
    while (ui < Uf.length) { emitU(ui); ui++; }
    while (out.length && out[out.length - 1] === '') out.pop();
    if (stats.bare) warnings.push(stats.bare + (stats.bare === 1 ? ' línea quedó' : ' líneas quedaron') + ' sin acordes porque no están en la fuente.');
    if (stats.approx && mode !== 'posicion') warnings.push(stats.approx + (stats.approx === 1 ? ' línea tiene' : ' líneas tienen') + ' palabras distintas a la fuente: los acordes están ubicados de forma aproximada.');
    return { text: out.join('\n'), stats: stats, warnings: warnings };
  }

  return { merge: merge, sim: sim, norm: norm };
});
