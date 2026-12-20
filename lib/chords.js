/* SPDX-License-Identifier: GPL-3.0-or-later */
/*
 * chords.js - logica pura del cancionero (sin DOM, sin red).
 * Funciona en node (CommonJS) y en el navegador (global Chords).
 *
 * Formato canonico de cada cancion: texto ChordPro.
 *   {title: ...} {artist: ...} {key: Sol} {capo: 2} {comment: Intro}
 *   [La]Mire hacia [Do#m]atras
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Chords = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ES = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
  var EN = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var NAT = [0, 2, 4, 5, 7, 9, 11];
  var SHARP_IDX = [[0, ''], [0, '#'], [1, ''], [1, '#'], [2, ''], [3, ''], [3, '#'], [4, ''], [4, '#'], [5, ''], [5, '#'], [6, '']];
  var FLAT_IDX = [[0, ''], [1, 'b'], [1, ''], [2, 'b'], [2, ''], [3, ''], [4, 'b'], [4, ''], [5, 'b'], [5, ''], [6, 'b'], [6, '']];
  var SHARP_KEYS = [0, 7, 2, 9, 4, 11, 6]; // tonalidades mayores que se escriben con sostenidos
  var EASY_MAJ = [0, 7, 2, 9, 4]; // Do Sol Re La Mi
  var EASY_MIN = [9, 4, 2]; // La m, Mi m, Re m

  function mod(n) { return ((n % 12) + 12) % 12; }

  /* ---------- acordes sueltos ---------- */

  var ROOT = '(Do|Re|Mi|Fa|Sol|La|Si|[A-G])';
  var SUFFIX = '(?:maj|min|dim|aug|sus|add|m|M|\\u00ba|\\u00b0|\\+|-|\\d+|[#b](?=\\d)|\\(|\\))*';
  var CHORD_RE = new RegExp('^' + ROOT + '([#b]?)(' + SUFFIX + ')(?:/' + ROOT + '([#b]?))?$');

  function rootInfo(name, acc) {
    var es = ES.indexOf(name);
    var idx = es >= 0 ? es : EN.indexOf(name);
    return { semi: mod(NAT[idx] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0)), style: es >= 0 ? 'es' : 'en' };
  }

  function parseChord(tok) {
    var m = CHORD_RE.exec(String(tok));
    if (!m) return null;
    var r = rootInfo(m[1], m[2]);
    var out = { root: r.semi, style: r.style, suffix: m[3], bass: null, bassStyle: null };
    if (m[4]) {
      var b = rootInfo(m[4], m[5]);
      out.bass = b.semi;
      out.bassStyle = b.style;
    }
    return out;
  }

  function isMinor(suffix) { return /^(m(?!aj)|min|-)/.test(suffix); }

  function noteName(semi, style, pref) {
    var t = (pref === 'flat' ? FLAT_IDX : SHARP_IDX)[mod(semi)];
    return (style === 'es' ? ES : EN)[t[0]] + t[1];
  }

  // Sostenidos o bemoles segun la tonalidad (en menor, la de su relativo mayor).
  function prefForKey(semi, minor) {
    var major = minor ? mod(semi + 3) : mod(semi);
    return SHARP_KEYS.indexOf(major) >= 0 ? 'sharp' : 'flat';
  }

  function styleFor(orig, notation) {
    return (!notation || notation === 'orig') ? orig : notation;
  }

  // opts: { notation: 'es'|'en'|'orig', acc: 'sharp'|'flat'|undefined }
  function transposeToken(tok, shift, opts) {
    var c = parseChord(tok);
    if (!c) return tok;
    opts = opts || {};
    var st = styleFor(c.style, opts.notation);
    var bst = c.bass === null ? null : styleFor(c.bassStyle, opts.notation);
    var same = st === c.style && (bst === null || bst === c.bassStyle);
    if (mod(shift) === 0 && same && !opts.acc) return tok; // respeta la grafia original
    var pref = opts.acc || 'sharp';
    var s = noteName(c.root + shift, st, pref) + c.suffix;
    if (c.bass !== null) s += '/' + noteName(c.bass + shift, bst, pref);
    return s;
  }

  /* ---------- ChordPro -> modelo ---------- */

  function parseChordPro(text) {
    var meta = {};
    var lines = [];
    var tab = null; // bloque de tablatura abierto: {start_of_tab} ... {end_of_tab}
    function closeTab() {
      if (!tab) return;
      while (tab.rows.length && !tab.rows[tab.rows.length - 1].trim()) tab.rows.pop();
      if (tab.rows.length) lines.push(tab);
      tab = null;
    }
    String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach(function (raw) {
      var d = /^\s*\{\s*([A-Za-z_]+)\s*:?\s*(.*?)\s*\}\s*$/.exec(raw);
      if (tab) {
        var kk = d ? d[1].toLowerCase() : '';
        if (kk === 'end_of_tab' || kk === 'eot') { closeTab(); return; }
        if (kk === 'start_of_tab' || kk === 'sot') closeTab(); // bloque nuevo sin cerrar el anterior
        else { tab.rows.push(raw.replace(/\s+$/, '')); return; }
      }
      if (d) {
        var k = d[1].toLowerCase();
        var v = d[2];
        if (k === 'start_of_tab' || k === 'sot') { tab = { kind: 'tab', label: v, rows: [] }; return; }
        if (k === 'end_of_tab' || k === 'eot') return;
        if (k === 'title' || k === 't') meta.title = v;
        else if (k === 'subtitle' || k === 'st') meta.subtitle = v;
        else if (k === 'artist') meta.artist = v;
        else if (k === 'key') meta.key = v;
        else if (k === 'capo') meta.capo = parseInt(v, 10) || 0;
        else if (k === 'comment' || k === 'c') lines.push({ kind: 'comment', text: v });
        return;
      }
      if (!raw.trim()) { lines.push({ kind: 'blank' }); return; }
      var segs = [];
      var re = /\[([^\]]*)\]/g;
      var pos = 0;
      var m;
      var cur = { chord: null, text: '' };
      while ((m = re.exec(raw)) !== null) {
        cur.text = raw.slice(pos, m.index);
        if (cur.chord !== null || cur.text !== '') segs.push(cur);
        cur = { chord: m[1].trim(), text: '' };
        pos = m.index + m[0].length;
      }
      cur.text = raw.slice(pos);
      if (cur.chord !== null || cur.text !== '') segs.push(cur);
      var hasChord = segs.some(function (s) { return s.chord; });
      var onlyChords = hasChord && segs.every(function (s) { return s.text.trim() === ''; });
      if (onlyChords) {
        lines.push({ kind: 'chords', items: segs.filter(function (s) { return s.chord; }).map(function (s) { return { chord: s.chord }; }) });
      } else {
        lines.push({ kind: 'lyrics', segs: segs });
      }
    });
    closeTab();
    meta.capo = meta.capo || 0;
    return { meta: meta, lines: lines };
  }

  function firstChord(lines) {
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (l.kind === 'chords' && l.items.length) return l.items[0].chord;
      if (l.kind === 'lyrics') {
        for (var j = 0; j < l.segs.length; j++) if (l.segs[j].chord) return l.segs[j].chord;
      }
    }
    return null;
  }

  function detectTonic(meta, lines) {
    var c = meta.key ? parseChord(meta.key) : null;
    if (!c) { var f = firstChord(lines); c = f ? parseChord(f) : null; }
    if (!c) return null;
    return { semi: c.root, minor: isMinor(c.suffix), style: c.style };
  }

  /*
   * Aplica la vista elegida por la persona.
   * opts: { transpose: semitonos, capo: traste (por defecto el de la cancion),
   *         notation: 'es'|'en'|'orig', acc: 'auto'|'sharp'|'flat' }
   * Formas mostradas = tono original + transposicion + capo original - capo elegido.
   */
  function view(text, opts) {
    opts = opts || {};
    var song = parseChordPro(text);
    var meta = song.meta;
    var metaCapo = meta.capo || 0;
    var t = opts.transpose || 0;
    var capo = opts.capo == null ? metaCapo : opts.capo;
    var shift = t + metaCapo - capo;
    var tonic = detectTonic(meta, song.lines);
    var notation = opts.notation || 'orig';
    var accMode = opts.acc || 'auto';
    var pref = accMode === 'auto' ? (tonic ? prefForKey(tonic.semi + shift, tonic.minor) : 'sharp') : accMode;
    // Siempre se normaliza la grafia: todos los acordes con sostenidos o todos con bemoles, nunca mezclados.
    var o = { notation: notation, acc: pref };
    function tr(ch) { return ch ? transposeToken(ch, shift, o) : ch; }

    var lines = song.lines.map(function (l) {
      if (l.kind === 'chords') return { kind: 'chords', items: l.items.map(function (it) { return { chord: tr(it.chord) }; }) };
      if (l.kind === 'lyrics') return { kind: 'lyrics', segs: l.segs.map(function (s) { return { chord: tr(s.chord), text: s.text }; }) };
      return l;
    });

    var info = { shapeKey: null, soundKey: null, capoOptions: [], capo: capo, shift: shift };
    if (tonic) {
      var st = styleFor(tonic.style, notation);
      var minorSfx = tonic.minor ? 'm' : '';
      info.shapeKey = noteName(tonic.semi + shift, st, pref) + minorSfx;
      var soundSemi = tonic.semi + metaCapo + t;
      var soundPref = accMode === 'auto' ? prefForKey(soundSemi, tonic.minor) : accMode;
      info.soundKey = noteName(soundSemi, st, soundPref) + minorSfx;
      for (var c = 0; c <= 9; c++) {
        var sh = mod(soundSemi - c);
        info.capoOptions.push({
          capo: c,
          shape: noteName(sh, st, prefForKey(sh, tonic.minor)) + minorSfx,
          easy: (tonic.minor ? EASY_MIN : EASY_MAJ).indexOf(sh) >= 0
        });
      }
    }
    return { meta: meta, lines: lines, info: info };
  }

  /* ---------- modelo -> texto plano (acordes sobre la letra) ---------- */

  function layoutLine(segs) {
    var ch = '';
    var ly = '';
    segs.forEach(function (s) {
      if (s.chord) {
        var col = ly.length;
        if (ch.length > 0 && col < ch.length + 1) col = ch.length + 1;
        if (ly.length < col) ly += new Array(col - ly.length + 1).join(' ');
        ch += new Array(col - ch.length + 1).join(' ') + s.chord;
      }
      ly += s.text;
    });
    return { chords: ch, lyric: ly.replace(/\s+$/, '') };
  }

  function toPlainLines(v) {
    var out = [];
    v.lines.forEach(function (l) {
      if (l.kind === 'blank') out.push({ kind: 'blank', text: '' });
      else if (l.kind === 'comment') out.push({ kind: 'comment', text: l.text });
      else if (l.kind === 'chords') out.push({ kind: 'chords', text: l.items.map(function (i) { return i.chord; }).join(' ') });
      else if (l.kind === 'tab') {
        if (l.label) out.push({ kind: 'comment', text: l.label });
        l.rows.forEach(function (r) { out.push({ kind: 'tab', text: r }); });
      } else {
        var r = layoutLine(l.segs);
        if (r.chords) out.push({ kind: 'chords', text: r.chords });
        out.push({ kind: 'lyric', text: r.lyric });
      }
    });
    return out;
  }

  function toPlainText(v) {
    return toPlainLines(v).map(function (l) { return l.text; }).join('\n');
  }

  /* ---------- texto pegado (acordes sobre la letra) -> ChordPro ---------- */

  var LABEL_WORDS = /^\[?(intro|introducci[oó]n|puente|solo|coda|final|fin|outro|estribillo|coro|verso|estrofa|pre-?estribillo|pre-?coro|bridge|chorus|verse|interludio|instrumental)\]?:?$/i;
  var LABEL_TOKEN = /^(?:\(?x\d+\)?|\(?\d+x\)?|\|+|\.{2,}|-+|\/+|N\.?C\.?)$/i;
  var WEAK = /^(Do|Re|Mi|Fa|Sol|La|Si|A)$/;

  function isLabel(tok) { return /:$/.test(tok) || LABEL_WORDS.test(tok) || LABEL_TOKEN.test(tok); }

  function scan(line) {
    var re = /\S+/g;
    var m;
    var chords = [];
    var labels = [];
    var any = false;
    while ((m = re.exec(line)) !== null) {
      any = true;
      var tk = { t: m[0], col: m.index };
      if (parseChord(m[0])) chords.push(tk);
      else if (isLabel(m[0])) labels.push(tk);
      else return null;
    }
    if (!any || !chords.length) return null;
    return { chords: chords, labels: labels };
  }

  function cleanLabel(s) { return s.replace(/[\[\]:]/g, '').trim(); }

  function looksLikeChordPro(text) {
    var s = String(text || '');
    if (/^\s*\{\s*(title|t|artist|key|capo|comment|c)\s*:/mi.test(s) || /^\s*\{\s*(start_of_tab|sot)\b/mi.test(s)) return true;
    var re = /\[([^\]\n]+)\]/g;
    var m;
    while ((m = re.exec(s)) !== null) if (parseChord(m[1].trim())) return true;
    return false;
  }

  // Fila de tablatura ASCII: etiqueta de cuerda opcional, barra, y guiones con numeros y tecnicas (h p b r s v t x / \\ ~ ^).
  var TAB_ROW = /^\s*(?:[A-Ga-g][#b]?)?\s?[|:][-0-9hpbrsvtxX\/\\~^()<>|.*=:\s]*$/;
  function isTabRow(line) {
    var s = String(line == null ? '' : line);
    return TAB_ROW.test(s) && (s.match(/-/g) || []).length >= 4;
  }
  // Primer y ultimo indice de la tablatura (4 o mas filas seguidas) que contiene la fila i, o null.
  function tabRunAt(rows, i) {
    if (!isTabRow(rows[i])) return null;
    var a = i, b = i;
    while (a > 0 && isTabRow(rows[a - 1])) a--;
    while (b < rows.length - 1 && isTabRow(rows[b + 1])) b++;
    return b - a + 1 >= 4 ? { from: a, to: b } : null;
  }
  function dedent(rows) {
    var min = Infinity;
    rows.forEach(function (r) { var m = /^\s*/.exec(r)[0].length; if (r.trim() && m < min) min = m; });
    if (!isFinite(min)) min = 0;
    return rows.map(function (r) { return r.slice(min).replace(/\s+$/, ''); });
  }

  function importPlain(text) {
    var src = String(text || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
    var out = [];
    var ambiguous = [];
    for (var i = 0; i < src.length; i++) {
      var line = src[i];
      var next = src[i + 1];
      if (!line.trim()) { out.push(''); continue; }
      var run = tabRunAt(src, i);
      if (run) {
        out.push('{start_of_tab}');
        dedent(src.slice(run.from, run.to + 1)).forEach(function (r) { out.push(r); });
        out.push('{end_of_tab}');
        i = run.to;
        continue;
      }
      if (LABEL_WORDS.test(line.trim())) { out.push('{comment: ' + cleanLabel(line) + '}'); continue; }
      var info = scan(line);
      if (info) {
        var nextInfo = next !== undefined && next.trim() ? scan(next) : null;
        var nextIsLyric = next !== undefined && next.trim() !== '' && !nextInfo && !LABEL_WORDS.test(next.trim());
        var lone = info.chords.length === 1 && info.labels.length === 0 && WEAK.test(info.chords[0].t);
        if (!(lone && !nextIsLyric)) {
          if (info.chords.every(function (c) { return WEAK.test(c.t); })) ambiguous.push(i + 1);
          var labelText = info.labels.map(function (l) { return cleanLabel(l.t); }).filter(Boolean).join(' ');
          if (labelText) out.push('{comment: ' + labelText + '}');
          if (nextIsLyric) {
            var cs = info.chords;
            var lyric = next;
            var lastCol = cs[cs.length - 1].col;
            if (lyric.length < lastCol) lyric += new Array(lastCol - lyric.length + 1).join(' ');
            var res = lyric.slice(0, cs[0].col);
            for (var k = 0; k < cs.length; k++) {
              res += '[' + cs[k].t + ']' + lyric.slice(cs[k].col, k + 1 < cs.length ? cs[k + 1].col : undefined);
            }
            out.push(res.replace(/\s+$/, '').replace(/\[([^\]]*)\]\s*$/, '[$1]'));
            i++;
          } else {
            out.push(info.chords.map(function (c) { return '[' + c.t + ']'; }).join(' '));
          }
          continue;
        }
      }
      out.push(line.replace(/\[/g, '(').replace(/\]/g, ')'));
    }
    return { chordpro: out.join('\n'), ambiguous: ambiguous };
  }

  /* ---------- transposicion permanente del texto ChordPro ---------- */

  function transposeText(text, shift, opts) {
    opts = opts || {};
    var song = parseChordPro(text);
    var tonic = detectTonic(song.meta, song.lines);
    var accMode = opts.acc || 'auto';
    var pref = accMode === 'auto' ? (tonic ? prefForKey(tonic.semi + shift, tonic.minor) : 'sharp') : accMode;
    var o = { notation: opts.notation || 'orig', acc: pref };
    var inTab = false, keyDone = false;
    return String(text || '').replace(/\r\n?/g, '\n').split('\n').map(function (ln) {
      var d = /^\s*\{\s*([A-Za-z_]+)/.exec(ln);
      var k = d ? d[1].toLowerCase() : '';
      if (k === 'start_of_tab' || k === 'sot') { inTab = true; return ln; }
      if (k === 'end_of_tab' || k === 'eot') { inTab = false; return ln; }
      if (inTab) return ln;
      ln = ln.replace(/\[([^\]]*)\]/g, function (_, c) { return '[' + transposeToken(c.trim(), shift, o) + ']'; });
      if (!keyDone && /\{\s*key\s*:/i.test(ln)) {
        keyDone = true;
        ln = ln.replace(/\{\s*key\s*:\s*([^}]*?)\s*\}/i, function (_, kk) { return '{key: ' + transposeToken(kk, shift, o) + '}'; });
      }
      return ln;
    }).join('\n');
  }

  return {
    parseChord: parseChord,
    transposeToken: transposeToken,
    noteName: noteName,
    prefForKey: prefForKey,
    parseChordPro: parseChordPro,
    view: view,
    layoutLine: layoutLine,
    toPlainLines: toPlainLines,
    toPlainText: toPlainText,
    importPlain: importPlain,
    looksLikeChordPro: looksLikeChordPro,
    isTabRow: isTabRow,
    transposeText: transposeText
  };
});
