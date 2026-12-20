/* SPDX-License-Identifier: GPL-3.0-or-later */
/* Repertorios (listas ordenadas de canciones): logica pura, sin DOM. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sets = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  function cleanName(n) { n = String(n == null ? '' : n).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); return n || 'Repertorio'; }
  function make(id, name, now) { return { id: id, name: cleanName(name), ids: [], updatedAt: now || 0 }; }
  function touch(s, ids, now) { return { id: s.id, name: s.name, ids: ids, updatedAt: now == null ? s.updatedAt : now }; }
  function has(s, id) { return s.ids.indexOf(id) >= 0; }
  function addSong(s, id, now) { return has(s, id) ? s : touch(s, s.ids.concat([id]), now); }
  function removeSong(s, id, now) { return has(s, id) ? touch(s, s.ids.filter(function (x) { return x !== id; }), now) : s; }
  function toggle(s, id, now) { return has(s, id) ? removeSong(s, id, now) : addSong(s, id, now); }
  function rename(s, name, now) { return { id: s.id, name: cleanName(name), ids: s.ids, updatedAt: now == null ? s.updatedAt : now }; }
  // Mueve la cancion de la posicion i en delta lugares (-1 sube, 1 baja). Fuera de rango no hace nada.
  function move(s, i, delta, now) {
    var j = i + delta;
    if (i < 0 || i >= s.ids.length || j < 0 || j >= s.ids.length || !delta) return s;
    var a = s.ids.slice(), t = a[i]; a[i] = a[j]; a[j] = t;
    return touch(s, a, now);
  }
  function prune(s, valid) {
    var ok = {}; valid.forEach(function (x) { ok[x] = 1; });
    var ids = s.ids.filter(function (x) { return ok[x]; });
    return ids.length === s.ids.length ? s : touch(s, ids);
  }
  function neighbors(s, i) { return { prev: i > 0 ? s.ids[i - 1] : null, next: i >= 0 && i < s.ids.length - 1 ? s.ids[i + 1] : null }; }
  // Valida datos que vienen de almacenamiento o de un respaldo: nunca confiar en su forma.
  function normalize(list) {
    var out = [], seen = {};
    (Array.isArray(list) ? list : []).forEach(function (x) {
      if (out.length >= 100 || !x || typeof x.id !== 'string' || !ID_RE.test(x.id) || seen[x.id]) return;
      seen[x.id] = 1;
      var ids = [], dup = {};
      (Array.isArray(x.ids) ? x.ids : []).forEach(function (i) { if (typeof i === 'string' && ID_RE.test(i) && !dup[i] && ids.length < 500) { dup[i] = 1; ids.push(i); } });
      out.push({ id: x.id, name: cleanName(x.name), ids: ids, updatedAt: +x.updatedAt > 0 ? +x.updatedAt : 0 });
    });
    return out;
  }
  // Al importar un respaldo, los repertorios con el mismo id se reemplazan y los nuevos se suman.
  function merge(current, incoming) {
    var inc = normalize(incoming), byId = {};
    inc.forEach(function (s) { byId[s.id] = s; });
    var out = current.map(function (s) { return byId[s.id] || s; });
    var have = {}; current.forEach(function (s) { have[s.id] = 1; });
    inc.forEach(function (s) { if (!have[s.id]) out.push(s); });
    return out.slice(0, 100);
  }
  return { cleanName: cleanName, make: make, has: has, addSong: addSong, removeSong: removeSong, toggle: toggle, rename: rename, move: move, prune: prune, neighbors: neighbors, normalize: normalize, merge: merge };
});
