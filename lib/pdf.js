/* SPDX-License-Identifier: GPL-3.0-or-later */
/*
 * pdf.js - generador de PDF minimo y sin dependencias para partituras de texto.
 * Usa las fuentes estandar del PDF (Courier, Helvetica), asi que no incrusta nada
 * y funciona sin conexion. Funciona en node y en el navegador (global CancioneroPdf).
 *
 * build({ title, artist, info, lines }) -> Uint8Array
 *   lines: [{ kind: 'chords'|'lyric'|'comment'|'blank'|'tab', text }]  (ver Chords.toPlainLines)
 *   Las filas 'tab' consecutivas forman una tablatura: si no entra en el ancho de la pagina se parte en tramos.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CancioneroPdf = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WIN1252 = {
    0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87,
    0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91,
    0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98,
    0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F
  };

  // Texto -> literal PDF "(...)" en WinAnsi, todo ASCII (los bytes altos van en octal).
  function lit(str) {
    var out = '';
    for (var ch of String(str)) {
      var cp = ch.codePointAt(0);
      var b;
      if (cp === 9) b = 32;
      else if (cp < 32) continue;
      else if (cp < 128) b = cp;
      else if (cp >= 0xA0 && cp <= 0xFF) b = cp;
      else if (WIN1252[cp]) b = WIN1252[cp];
      else b = 63; // ?
      if (b === 40 || b === 41 || b === 92) out += '\\' + String.fromCharCode(b);
      else if (b < 128) out += String.fromCharCode(b);
      else out += '\\' + ('00' + b.toString(8)).slice(-3);
    }
    return '(' + out + ')';
  }

  // Parte una tablatura (filas de igual largo) en tramos de hasta `cap` caracteres, cortando de preferencia
  // despues de una barra de compas comun a todas las cuerdas. Los tramos siguientes repiten la etiqueta de cada cuerda.
  function wrapTab(rows, cap) {
    var L = 0;
    rows.forEach(function (r) { if (r.length > L) L = r.length; });
    if (L <= cap || cap < 12) return [rows];
    rows = rows.map(function (r) { return r + new Array(L - r.length + 1).join('-'); });
    var labels = rows.map(function (r) { var m = /^\s*([A-Ga-g][#b]?)?\s?[|:]/.exec(r); return m && m[1] ? m[1] : ''; });
    var out = [], pos = 0, first = true;
    while (pos < L) {
      var room = cap - (first ? 0 : 2); // los tramos siguientes llevan "x|" adelante
      if (pos + room >= L) { out.push(rows.map(function (r, i) { return (first ? '' : labels[i] + '|') + r.slice(pos); })); break; }
      var cut = -1, e;
      for (e = pos + room; e > pos + room * 0.4; e--) {
        if (rows.every(function (r) { return r.charAt(e - 1) === '|'; })) { cut = e; break; }
      }
      if (cut < 0) for (e = pos + room; e > pos + room * 0.4; e--) {
        if (rows.every(function (r) { return r.charAt(e - 1) === '-'; })) { cut = e; break; }
      }
      if (cut < 0) cut = pos + room;
      var from = pos;
      out.push(rows.map(function (r, i) { return (first ? '' : labels[i] + '|') + r.slice(from, cut); }));
      pos = cut; first = false;
      // si el siguiente tramo empieza con la barra que cerro el anterior, no se repite
    }
    return out;
  }
  function expandTabs(lines, cap) {
    var out = [], i = 0;
    while (i < lines.length) {
      if (lines[i].kind !== 'tab') { out.push(lines[i]); i++; continue; }
      var rows = [];
      while (i < lines.length && lines[i].kind === 'tab') { rows.push(lines[i].text); i++; }
      wrapTab(rows, cap).forEach(function (sys, k) {
        if (k) out.push({ kind: 'blank', text: '' });
        sys.forEach(function (t) { out.push({ kind: 'tab', text: t }); });
      });
    }
    return out;
  }

  function num(n) { return (Math.round(n * 100) / 100).toString(); }

  function build(doc) {
    var W = 595.28, H = 841.89, ML = 50, MR = 50, MT = 54, MB = 52;
    var lines = doc.lines || [];
    var maxChars = 1;
    lines.forEach(function (l) {
      if (l.kind === 'chords' || l.kind === 'lyric') maxChars = Math.max(maxChars, Array.from(l.text).length);
    });
    var size = Math.max(7, Math.min(12.5, (W - ML - MR) / (0.6 * maxChars)));
    lines = expandTabs(lines, Math.floor((W - ML - MR) / (0.6 * size)));
    var lead = size * 1.3;
    var BLUE = '0.13 0.31 0.82 rg';
    var INK = '0.08 0.09 0.12 rg';
    var GRAY = '0.38 0.4 0.45 rg';

    var pages = [];
    var cur = null;
    var y = 0;

    function put(font, fs, x, yy, text, color) {
      cur.push('BT ' + color + ' /' + font + ' ' + num(fs) + ' Tf ' + num(x) + ' ' + num(yy) + ' Td ' + lit(text) + ' Tj ET');
    }

    function newPage() {
      cur = [];
      pages.push(cur);
      y = H - MT;
      if (pages.length === 1) {
        y -= 18;
        put('F4', 18, ML, y, doc.title || 'Sin titulo', INK);
        if (doc.artist) { y -= 16; put('F3', 11, ML, y, doc.artist, GRAY); }
        if (doc.info) { y -= 15; put('F3', 9.5, ML, y, doc.info, GRAY); }
        y -= 9;
        cur.push('0.8 0.82 0.86 RG 0.6 w ' + num(ML) + ' ' + num(y) + ' m ' + num(W - MR) + ' ' + num(y) + ' l S');
        y -= 10;
      } else {
        put('F3', 9, ML, H - MT + 6, doc.title || '', GRAY);
        y -= 14;
      }
    }

    // ---- diagramas de acordes (vectores; usan las primitivas de ChordDiagrams.layout) ----
    var DG = doc.diagrams || [];
    var DS = 0.55, CELL_W = 100 * DS + 10, CELL_H = 120 * DS + 18;
    function circle(cx, cy, r) {
      var k = 0.5523 * r;
      return num(cx + r) + ' ' + num(cy) + ' m ' +
        num(cx + r) + ' ' + num(cy + k) + ' ' + num(cx + k) + ' ' + num(cy + r) + ' ' + num(cx) + ' ' + num(cy + r) + ' c ' +
        num(cx - k) + ' ' + num(cy + r) + ' ' + num(cx - r) + ' ' + num(cy + k) + ' ' + num(cx - r) + ' ' + num(cy) + ' c ' +
        num(cx - r) + ' ' + num(cy - k) + ' ' + num(cx - k) + ' ' + num(cy - r) + ' ' + num(cx) + ' ' + num(cy - r) + ' c ' +
        num(cx + k) + ' ' + num(cy - r) + ' ' + num(cx + r) + ' ' + num(cy - k) + ' ' + num(cx + r) + ' ' + num(cy) + ' c';
    }
    function drawDiagram(item, ox, top) {
      var L = item.layout;
      var oy = top - 13; // el nombre va arriba
      function X(vx) { return ox + vx * DS; }
      function Y(vy) { return oy - vy * DS; }
      var nameW = String(item.name).length * 10 * 0.58;
      put('F4', 10, X(53) - nameW / 2, top - 9, item.name, BLUE);
      cur.push('0.6 0.62 0.67 RG 0.5 w');
      L.frets.forEach(function (f) {
        cur.push((f.nut ? '0.2 0.22 0.27 RG 1.8 w ' : '0.6 0.62 0.67 RG 0.5 w ') + num(X(f.x1)) + ' ' + num(Y(f.y)) + ' m ' + num(X(f.x2)) + ' ' + num(Y(f.y)) + ' l S');
      });
      cur.push('0.6 0.62 0.67 RG 0.5 w');
      L.strings.forEach(function (s) { cur.push(num(X(s.x)) + ' ' + num(Y(s.y1)) + ' m ' + num(X(s.x)) + ' ' + num(Y(s.y2)) + ' l S'); });
      cur.push('0.2 0.22 0.27 RG 0.7 w');
      L.markers.forEach(function (m) {
        if (m.type === 'o') cur.push(circle(X(m.x), Y(m.y - 1), 3.2 * DS) + ' S');
        else cur.push(num(X(m.x - 3)) + ' ' + num(Y(m.y - 4)) + ' m ' + num(X(m.x + 3)) + ' ' + num(Y(m.y + 2)) + ' l S ' +
          num(X(m.x + 3)) + ' ' + num(Y(m.y - 4)) + ' m ' + num(X(m.x - 3)) + ' ' + num(Y(m.y + 2)) + ' l S');
      });
      L.barres.forEach(function (b) {
        cur.push('1 J 0.13 0.31 0.82 RG ' + num(12.4 * DS) + ' w ' + num(X(b.x1)) + ' ' + num(Y(b.y)) + ' m ' + num(X(b.x2)) + ' ' + num(Y(b.y)) + ' l S 0 J');
        if (b.finger) put('F4', 7, X(b.x1) - 2, Y(b.y) - 2.4, String(b.finger), '1 1 1 rg');
      });
      L.dots.forEach(function (d) {
        cur.push('0.13 0.31 0.82 rg ' + circle(X(d.x), Y(d.y), d.r * DS) + ' f');
        if (d.finger) put('F4', 7, X(d.x) - 2, Y(d.y) - 2.4, String(d.finger), '1 1 1 rg');
      });
      if (L.baseLabel) put('F3', 8, X(L.baseLabel.x), Y(L.baseLabel.y), L.baseLabel.text, GRAY);
    }
    function placeDiagrams() {
      if (!DG.length) return;
      var perRow = Math.max(1, Math.floor((W - ML - MR) / CELL_W));
      if (y - 14 - CELL_H < MB) newPage();
      y -= 12;
      put('F4', 8, ML, y, 'ACORDES', GRAY);
      y -= 4;
      for (var r = 0; r < DG.length; r += perRow) {
        if (y - CELL_H < MB) newPage();
        for (var c = 0; c < perRow && r + c < DG.length; c++) drawDiagram(DG[r + c], ML + c * CELL_W, y);
        y -= CELL_H;
      }
      y -= 6;
    }

    newPage();
    if (doc.diagramsAt !== 'end') placeDiagrams();
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      var nxt = lines[i + 1];
      if (l.kind === 'blank') { y -= lead * 0.6; continue; }
      if (l.kind === 'comment') {
        if (y - lead * 2.6 < MB) newPage();
        y -= lead * 1.15;
        put('F4', size * 0.85, ML, y, String(l.text).toUpperCase(), GRAY);
        continue;
      }
      var need = (l.kind === 'chords' && nxt && nxt.kind === 'lyric') ? lead * 2 : lead;
      if (l.kind === 'tab' && (i === 0 || lines[i - 1].kind !== 'tab')) { // un tramo de tablatura no se corta entre paginas
        var k = 0;
        while (lines[i + k] && lines[i + k].kind === 'tab') k++;
        need = lead * k;
      }
      if (y - need < MB) newPage();
      y -= lead;
      if (l.kind === 'chords') put('F2', size, ML, y, l.text, BLUE);
      else put('F1', size, ML, y, l.text, INK);
    }

    if (doc.diagramsAt === 'end') placeDiagrams();

    if (pages.length > 1) {
      pages.forEach(function (p, idx) {
        var t = (idx + 1) + ' / ' + pages.length;
        p.push('BT ' + GRAY + ' /F3 9 Tf ' + num(W / 2 - 14) + ' ' + num(28) + ' Td ' + lit(t) + ' Tj ET');
      });
    }

    // Objetos: 1 catalogo, 2 paginas, 3..6 fuentes, 7 info, luego (pagina, contenido) por pagina.
    var objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    var kids = [];
    for (var p = 0; p < pages.length; p++) kids.push((8 + p * 2) + ' 0 R');
    objs[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pages.length + ' >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>';
    objs[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[6] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    objs[7] = '<< /Title ' + lit(doc.title || '') + ' /Producer ' + lit('Cancionero') + ' >>';
    pages.forEach(function (ops, idx) {
      var pageNo = 8 + idx * 2;
      var stream = ops.join('\n');
      objs[pageNo] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ' + (pageNo + 1) + ' 0 R >>';
      objs[pageNo + 1] = '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream';
    });

    var out = '%PDF-1.4\n';
    var offsets = [];
    for (var n = 1; n < objs.length; n++) {
      offsets[n] = out.length;
      out += n + ' 0 obj\n' + objs[n] + '\nendobj\n';
    }
    var xref = out.length;
    out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
    for (var k = 1; k < objs.length; k++) out += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + objs.length + ' /Root 1 0 R /Info 7 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';

    var bytes = new Uint8Array(out.length);
    for (var b = 0; b < out.length; b++) bytes[b] = out.charCodeAt(b) & 0xFF;
    return bytes;
  }

  return { build: build, wrapTab: wrapTab, lit: lit };
});
