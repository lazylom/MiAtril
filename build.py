#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Arma las distintas salidas de Mi Atril a partir de app.src.html y lib/*.js:

  docs/        web publica independiente (GitHub Pages y base de la app Android): index.html, sw.js, manifest, iconos
  dist/test.html  pagina de pruebas (sin esqueleto de claude.ai), la usan los tests de interfaz
  dist/app.html   version para publicar como Artifact en claude.ai; si existe private/extra-examples.txt
                  se agregan esos ejemplos (esa carpeta no forma parte del repositorio)
"""
import hashlib
import pathlib
import re
import shutil

root = pathlib.Path(__file__).parent
read = lambda *p: (root.joinpath(*p)).read_text(encoding="utf-8")

src = read("app.src.html")
libs = {"/*__CHORDS__*/": read("lib", "chords.js"), "/*__PDF__*/": read("lib", "pdf.js"), "/*__DIAGRAMS__*/": read("lib", "diagrams.js"), "/*__TUNER__*/": read("lib", "tuner.js"), "/*__TAB__*/": read("lib", "tab.js"), "/*__METRO__*/": read("lib", "metro.js"), "/*__SETS__*/": read("lib", "sets.js"), "/*__UPKEEP__*/": read("lib", "upkeep.js"), "/*__MERGE__*/": read("lib", "merge.js")}
for name, code in libs.items():
    assert "</script" not in code.lower(), name + " contiene </script"


import json
support = json.loads(read("support.json")).get("links", [])
assert all(str(l.get("url", "")).startswith("https://") for l in support), "support.json: solo enlaces https"


import os
pkg = json.loads(read("package.json"))
APP_VERSION = re.sub(r"^v", "", os.environ.get("APP_VERSION", "").strip()) or pkg["version"]
assert re.fullmatch(r"\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?", APP_VERSION), "APP_VERSION invalida: " + APP_VERSION
project = json.loads(read("project.json"))
REPO = project.get("repo", "").strip()
assert REPO == "" or re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+", REPO), "project.json: repo debe ser usuario/repositorio"


def assemble(extra=""):
    out = src.replace("/*__APP_VERSION__*/", APP_VERSION).replace("/*__REPO__*/", REPO).replace("/*__EXTRA_EXAMPLES__*/", extra).replace("/*__SUPPORT__*/", json.dumps(support, ensure_ascii=False)[1:-1].replace("<", "\\u003c"))
    for k, v in libs.items():
        out = out.replace(k, v)
    return out


public = assemble()
private_file = root / "private" / "extra-examples.txt"
artifact = assemble(private_file.read_text(encoding="utf-8")) if private_file.exists() else public

dist = root / "dist"
dist.mkdir(exist_ok=True)
(dist / "app.html").write_text(artifact, encoding="utf-8")

skeleton = (
    '<!doctype html><html lang="es"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
    'body{margin:0;font:14px system-ui,sans-serif}[hidden]{display:none!important}</style></head><body>'
)
(dist / "test.html").write_text(skeleton + public + "</body></html>", encoding="utf-8")

# ---------- version independiente (docs/) ----------
shim = read("standalone", "shim.js")
assert "</script" not in shim.lower()
body = re.sub(r"<title>.*?</title>\s*", "", public, count=1, flags=re.S)
body = re.sub(r'<meta name="claude:[^>]*>\s*', "", body)
head = (
    '<!doctype html><html lang="es"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    "<title>Mi Atril</title>"
    '<meta name="description" content="Mi Atril: tu cancionero libre y sin anuncios: acordes sobre la letra, transposición, capo, digitaciones y PDF.">'
    '<meta name="theme-color" content="#2250D0">'
    '<link rel="manifest" href="manifest.webmanifest">'
    '<link rel="icon" type="image/png" href="icons/favicon.png">'
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">'
    '<meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes">'
    '<style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
    'body{margin:0;font:14px system-ui,sans-serif}[hidden]{display:none!important}</style></head><body>'
)
index = head + "<script>" + shim + "</script>" + body + "</body></html>"

docs = root / "docs"
if docs.exists():
    shutil.rmtree(docs)
(docs / "icons").mkdir(parents=True)
manifest = read("standalone", "manifest.webmanifest")
version = hashlib.sha256((index + manifest).encode("utf-8")).hexdigest()[:10]
(docs / "index.html").write_text(index, encoding="utf-8")
(docs / "manifest.webmanifest").write_text(manifest, encoding="utf-8")
(docs / "sw.js").write_text(read("standalone", "sw.template.js").replace("__VERSION__", version), encoding="utf-8")
(docs / ".nojekyll").write_text("", encoding="utf-8")
for f in (root / "standalone" / "icons").glob("*.png"):
    shutil.copy(f, docs / "icons" / f.name)

assert "Despedida" not in index and "Seño me voy" not in index, "el ejemplo privado no debe ir en docs/"
print("ok artifact %d bytes, docs/index.html %d bytes, version %s" % (len(artifact), len(index), version))
