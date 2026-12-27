/* Mi Atril · SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Puente de la version independiente (la que corre fuera de claude.ai).
 * La app habla con `window.claude.use(nombre)`; aca se implementa lo que hace falta:
 *  - 'sample'    IA con la API key del propio usuario, directo desde el navegador. Proveedores: Anthropic,
 *                OpenAI (Responses API), Google Gemini y cualquier servidor compatible con OpenAI (Chat Completions).
 *  - 'downloads' solo dentro de la app Android (Capacitor): guarda en cache y abre "Compartir".
 *  - cualquier otra capacidad: null, y la app usa sus alternativas locales.
 * Tambien registra el service worker (modo sin conexion).
 */
(function () {
  'use strict';
  var STORE_KEY = 'cancionero.ai';
  var DEFAULT_MODEL = 'claude-sonnet-5-5';
  // Los nombres de modelo cambian seguido: son solo sugerencias y se pueden editar en Ajustes de IA.
  var PROVIDERS = {
    anthropic: { id: 'anthropic', label: 'Anthropic (Claude)', short: 'Claude', model: DEFAULT_MODEL, keyHint: 'sk-ant-…', web: true, vision: true, host: 'api.anthropic.com', consoleUrl: 'console.anthropic.com' },
    openai: { id: 'openai', label: 'OpenAI', short: 'OpenAI', model: 'gpt-5.5', keyHint: 'sk-…', web: true, vision: true, host: 'api.openai.com', consoleUrl: 'platform.openai.com' },
    gemini: { id: 'gemini', label: 'Google Gemini', short: 'Gemini', model: 'gemini-3.1-flash-lite', keyHint: 'AIza…', web: true, vision: true, host: 'generativelanguage.googleapis.com', consoleUrl: 'aistudio.google.com' },
    compat: { id: 'compat', label: 'Compatible con OpenAI (OpenRouter, Groq, Ollama, LM Studio…)', short: 'tu modelo', model: '', keyHint: 'clave (opcional en servidores locales)', web: false, vision: null, needsBase: true, host: '' }
  };
  var MAX_SIDE = 1568;
  var MEDIA = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  function isNative() {
    return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  }
  function raw() {
    try { var o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  }
  function pick(o) {
    return { key: String(o.key || ''), model: String(o.model || ''), web: o.web !== false, base: String(o.base || ''), vision: o.vision !== false };
  }
  // Guarda la configuracion de cada proveedor en `all`; los campos de nivel superior son los del proveedor activo.
  function load(provider) {
    var o = raw();
    var id = PROVIDERS[provider] ? provider : (PROVIDERS[o.provider] ? o.provider : 'anthropic');
    var own = (o.all && o.all[id]) || (id === (o.provider || 'anthropic') ? o : {});
    var c = pick(own);
    c.provider = id;
    return c;
  }
  function configured(c) { return PROVIDERS[c.provider].needsBase ? !!c.base : !!c.key; }
  function save(c) {
    var o = raw(), all = Object.assign({}, o.all || {});
    if (o.all === undefined && o.key) all[o.provider || 'anthropic'] = pick(o); // migra la clave de versiones anteriores
    all[c.provider] = pick(c);
    var flat = Object.assign({ provider: c.provider }, pick(c), { all: all });
    try { localStorage.setItem(STORE_KEY, JSON.stringify(flat)); return true; } catch (e) { return false; }
  }
  function fail(code, message, text) { var e = { code: code, message: message }; if (text) e.text = text; return e; }

  /* ---------- imagenes ---------- */
  function blobToBase64(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { rej(fail('image_rejected', 'No se pudo leer la imagen')); };
      r.readAsDataURL(blob);
    });
  }
  function prepareImage(blob) {
    if (!blob || MEDIA.indexOf(blob.type) < 0) return Promise.reject(fail('image_rejected', 'Tipo de imagen no admitido'));
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
      if (blob.size > 4.5 * 1024 * 1024) return Promise.reject(fail('image_rejected', 'Imagen demasiado grande'));
      return blobToBase64(blob).then(function (d) { return { media_type: blob.type, data: d }; });
    }
    return createImageBitmap(blob).then(function (bmp) {
      var k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(bmp, 0, 0, c.width, c.height);
      if (bmp.close) bmp.close();
      return new Promise(function (res, rej) {
        c.toBlob(function (b) { b ? res(b) : rej(fail('image_rejected', 'No se pudo procesar la imagen')); }, 'image/jpeg', 0.85);
      });
    }, function () { throw fail('image_rejected', 'No se pudo abrir la imagen'); })
      .then(function (b) { return blobToBase64(b).then(function (d) { return { media_type: 'image/jpeg', data: d }; }); });
  }

  /* ---------- Anthropic Messages API ---------- */
  function parseJsonTolerant(text) {
    var t = String(text || '').trim();
    try { return JSON.parse(t); } catch (e) { /* sigue */ }
    var f = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
    if (f) { try { return JSON.parse(f[1].trim()); } catch (e2) { /* sigue */ } }
    var a = Math.min.apply(null, ['{', '['].map(function (c) { var i = t.indexOf(c); return i < 0 ? Infinity : i; }));
    var b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (isFinite(a) && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e3) { /* nada */ } }
    throw fail('invalid_json', 'La respuesta no tiene JSON valido', t);
  }
  function finalText(blocks) {
    var last = -1;
    blocks.forEach(function (b, i) { if (b && b.type === 'web_search_tool_result') last = i; });
    var from = last >= 0 ? blocks.slice(last + 1) : blocks;
    var t = from.filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text; }).join('');
    if (!t.trim() && last >= 0) t = blocks.filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text; }).join('');
    return t;
  }
  function httpFail(status, detail, what) {
    if (status === 401 || status === 403) return fail('bad_key', detail || 'Clave rechazada');
    if (status === 429) return fail('rate_limited', detail || 'Limite de uso');
    if (/api key|api_key|apikey/i.test(detail) && status === 400) return fail('bad_key', detail);
    if (status === 404 || /model.*(not found|does not exist|not supported|unknown)|unknown model|no such model/i.test(detail)) return fail('model_not_found', detail || 'Modelo no encontrado');
    if (/web.?search|google_search|grounding|tool/i.test(detail)) return fail('web_search_unavailable', detail);
    if (status === 413 || /image/i.test(detail)) return fail('image_rejected', detail || 'Imagen rechazada');
    return fail('upstream_error', detail || ('Error ' + status));
  }
  async function post(url, headers, body, signal) {
    var res;
    try { res = await fetch(url, { method: 'POST', signal: signal, headers: Object.assign({ 'content-type': 'application/json' }, headers), body: JSON.stringify(body) }); }
    catch (e) {
      if (e && e.name === 'AbortError') throw fail('cancelled', 'Cancelado');
      throw fail('upstream_error', 'Sin conexion con el servidor de la IA');
    }
    if (!res.ok) {
      var detail = '';
      try { var j = await res.json(); detail = (j && j.error && (j.error.message || (typeof j.error === 'string' ? j.error : ''))) || (j && j.message) || ''; } catch (e) { /* sin detalle */ }
      throw httpFail(res.status, String(detail));
    }
    try { return await res.json(); } catch (e) { throw fail('upstream_error', 'Respuesta ilegible del servidor'); }
  }
  function dataUrl(im) { return 'data:' + im.media_type + ';base64,' + im.data; }

  async function askAnthropic(cfg, prompt, ims, useWeb, signal) {
    var content = ims.map(function (im) { return { type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } }; });
    content.push({ type: 'text', text: String(prompt) });
    var body = { model: cfg.model || PROVIDERS.anthropic.model, max_tokens: 8192, messages: [{ role: 'user', content: content }] };
    if (useWeb) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }];
    var all = [], stop = '';
    for (var round = 0; round < 4; round++) {
      var data = await post('https://api.anthropic.com/v1/messages', {
        'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true'
      }, body, signal);
      var blocks = Array.isArray(data.content) ? data.content : [];
      all = all.concat(blocks); stop = data.stop_reason || '';
      if (stop === 'pause_turn') { body.messages = [body.messages[0], { role: 'assistant', content: all }]; continue; }
      break;
    }
    return { text: finalText(all), truncated: stop === 'max_tokens' };
  }

  // OpenAI Responses API: entrada multimodal y herramienta web_search integrada.
  async function askOpenAI(cfg, prompt, ims, useWeb, signal) {
    var content = ims.map(function (im) { return { type: 'input_image', image_url: dataUrl(im) }; });
    content.push({ type: 'input_text', text: String(prompt) });
    var body = { model: cfg.model || PROVIDERS.openai.model, input: [{ role: 'user', content: content }], max_output_tokens: 8192 };
    if (useWeb) body.tools = [{ type: 'web_search' }];
    var data = await post('https://api.openai.com/v1/responses', { authorization: 'Bearer ' + cfg.key }, body, signal);
    var msgs = (Array.isArray(data.output) ? data.output : []).filter(function (o) { return o && o.type === 'message'; });
    var last = msgs.length ? msgs[msgs.length - 1] : null; // lo anterior es narracion previa a la busqueda
    var text = last && Array.isArray(last.content) ? last.content.filter(function (c) { return c && c.type === 'output_text'; }).map(function (c) { return c.text; }).join('') : '';
    if (!text && typeof data.output_text === 'string') text = data.output_text;
    var inc = data.status === 'incomplete' && data.incomplete_details && data.incomplete_details.reason === 'max_output_tokens';
    return { text: text, truncated: !!inc };
  }

  // Google Gemini (generateContent). No se usa responseMimeType: con busqueda no siempre se admite, asi que el JSON se pide en el texto.
  async function askGemini(cfg, prompt, ims, useWeb, signal) {
    var parts = ims.map(function (im) { return { inline_data: { mime_type: im.media_type, data: im.data } }; });
    parts.push({ text: String(prompt) });
    var body = { contents: [{ role: 'user', parts: parts }], generationConfig: { maxOutputTokens: 8192 } };
    if (useWeb) body.tools = [{ google_search: {} }];
    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(cfg.model || PROVIDERS.gemini.model) + ':generateContent';
    var data = await post(url, { 'x-goog-api-key': cfg.key }, body, signal);
    var cand = Array.isArray(data.candidates) ? data.candidates[0] : null;
    if (!cand) throw fail('refused', 'El modelo no devolvio respuesta');
    var ps = cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
    var text = ps.filter(function (x) { return x && typeof x.text === 'string' && !x.thought; }).map(function (x) { return x.text; }).join('');
    return { text: text, truncated: cand.finishReason === 'MAX_TOKENS' };
  }

  // Cualquier servidor compatible con OpenAI (Chat Completions): OpenRouter, Groq, Ollama, LM Studio, etc.
  async function askCompat(cfg, prompt, ims, useWeb, signal) {
    var base = cfg.base.replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) throw fail('upstream_error', 'La direccion del servidor debe empezar con http:// o https://');
    var content = String(prompt);
    if (ims.length) {
      content = ims.map(function (im) { return { type: 'image_url', image_url: { url: dataUrl(im) } }; });
      content.push({ type: 'text', text: String(prompt) });
    }
    var headers = cfg.key ? { authorization: 'Bearer ' + cfg.key } : {};
    var data = await post(base + '/chat/completions', headers, { model: cfg.model, messages: [{ role: 'user', content: content }], max_tokens: 8192 }, signal);
    var ch = Array.isArray(data.choices) ? data.choices[0] : null;
    var m = ch && ch.message ? ch.message.content : '';
    var text = Array.isArray(m) ? m.map(function (x) { return x && x.text ? x.text : ''; }).join('') : String(m || '');
    return { text: text, truncated: !!ch && ch.finish_reason === 'length' };
  }

  var webBlocked = {}; // proveedor:modelo cuya busqueda web fue rechazada en esta sesion
  async function ask(prompt, opts) {
    opts = opts || {};
    var cfg = load();
    var prov = PROVIDERS[cfg.provider];
    if (!configured(cfg)) throw fail('bad_key', prov.needsBase ? 'Falta la direccion del servidor' : 'Falta la API key');
    var files = opts.images ? (opts.images.length !== undefined && !opts.images.type ? Array.prototype.slice.call(opts.images) : [opts.images]) : [];
    if (files.length && !supportsImages(cfg)) throw fail('image_rejected', 'El modelo configurado no lee imagenes');
    var ims = [];
    for (var i = 0; i < files.length; i++) ims.push(await prepareImage(files[i]));
    var wkey = cfg.provider + ':' + (cfg.model || '');
    var useWeb = !!opts.webSearch && prov.web && cfg.web !== false && !webBlocked[wkey];
    var fn = cfg.provider === 'openai' ? askOpenAI : cfg.provider === 'gemini' ? askGemini : cfg.provider === 'compat' ? askCompat : askAnthropic;
    var r, noWeb = false;
    try { r = await fn(cfg, prompt, ims, useWeb, opts.signal); }
    catch (e) {
      // La busqueda web es una herramienta aparte: muchas cuentas gratis la rechazan al instante (cupo 0) aunque
      // el modelo si tenga cupo. En ese caso se reintenta una vez sin busqueda y se avisa.
      if (useWeb && e && (e.code === 'rate_limited' || e.code === 'web_search_unavailable')) {
        r = await fn(cfg, prompt, ims, false, opts.signal);
        webBlocked[wkey] = true; noWeb = true;
      } else throw e;
    }
    if (!String(r.text || '').trim()) throw fail('empty_completion', 'Respuesta vacia');
    r.noWeb = noWeb;
    return r;
  }
  function supportsImages(cfg) { var v = PROVIDERS[cfg.provider].vision; return v === null ? cfg.vision !== false : v; }
  function sample() { return Promise.reject(fail('invalid_request', 'Usar sample.json')); }
  sample.json = function (prompt, opts) {
    return ask(prompt, opts).then(function (r) {
      if (r.truncated) throw fail('invalid_json', 'Respuesta cortada por el limite de largo', r.text);
      var v = parseJsonTolerant(r.text);
      if (r.noWeb && v && typeof v === 'object' && !Array.isArray(v)) {
        v.warnings = (Array.isArray(v.warnings) ? v.warnings : []).concat(['Tu cuenta o plan no permite la búsqueda web con este modelo, así que la IA respondió sin buscar: lo que devuelve sale de su memoria y puede tener errores.']);
        if ('sources' in v) v.sources = [];
      }
      return v;
    });
  };
  sample.limits = function () {
    var cfg = load(), prov = PROVIDERS[cfg.provider];
    return Promise.resolve({
      maxPromptBytes: 262144, webSearch: !!prov.web && cfg.web !== false && !webBlocked[cfg.provider + ':' + (cfg.model || '')],
      images: supportsImages(cfg) ? { maxCount: 5, maxInputBytes: 20 * 1024 * 1024, mediaTypes: MEDIA.slice() } : false
    });
  };

  /* ---------- descargas nativas (solo app Android) ---------- */
  function toBase64(data) {
    if (typeof data === 'string') return Promise.resolve(btoa(unescape(encodeURIComponent(data))));
    return blobToBase64(data instanceof Blob ? data : new Blob([data]));
  }
  function nativeDownloads() {
    if (!isNative()) return null;
    var P = window.Capacitor.Plugins || {};
    if (!P.Filesystem || !P.Share) return null;
    return {
      save: function (o) {
        return toBase64(o.data).then(function (b64) { return P.Filesystem.writeFile({ path: o.filename, data: b64, directory: 'CACHE' }); })
          .then(function (r) { return P.Share.share({ title: o.filename, url: r.uri, dialogTitle: 'Guardar o compartir' }); })
          .catch(function (e) {
            if (e && /cancel/i.test(String(e.message || e))) throw { code: 'declined' };
            throw e;
          });
      }
    };
  }

  window.claude = {
    use: function (name) {
      if (name === 'sample') return Promise.resolve(configured(load()) ? sample : null);
      if (name === 'downloads') return Promise.resolve(nativeDownloads());
      return Promise.resolve(null);
    }
  };
  window.CancioneroAI = {
    providers: Object.keys(PROVIDERS).map(function (k) { return PROVIDERS[k]; }),
    defaultModel: DEFAULT_MODEL,
    // Configuracion de un proveedor (por defecto el activo).
    get: function (provider) { return load(provider); },
    active: function () { return load().provider; },
    name: function () { return PROVIDERS[load().provider].short; },
    // Guarda la configuracion y deja ese proveedor como el activo.
    set: function (c) { return save({ provider: PROVIDERS[c.provider] ? c.provider : 'anthropic', key: c.key, model: c.model, web: c.web, base: c.base, vision: c.vision }); },
    // Borra la clave del proveedor indicado (o del activo); si no queda ninguna configurada, borra todo.
    clear: function (provider) {
      var id = PROVIDERS[provider] ? provider : load().provider;
      var o = raw(), all = Object.assign({}, o.all || {});
      if (o.all === undefined && o.key) all[o.provider || 'anthropic'] = pick(o);
      delete all[id];
      var left = Object.keys(all);
      try {
        if (!left.length) { localStorage.removeItem(STORE_KEY); return; }
        var next = left[0];
        localStorage.setItem(STORE_KEY, JSON.stringify(Object.assign({ provider: next }, pick(all[next]), { all: all })));
      } catch (e) { /* nada */ }
    },
    // Prueba corta de conexion con la configuracion guardada.
    test: function () {
      return ask('Respondé solo con este JSON: {"ok": true}', {}).then(function (r) { return { ok: true, text: r.text }; });
    }
  };

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !isNative()) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* sin offline */ }); });
  }
})();
