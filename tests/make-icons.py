#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Genera los iconos (PNG) a partir de un diagrama de acorde dibujado en SVG. Uso: python3 tests/make-icons.py"""
import pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
BLUE = '#2250D0'
GRAD = '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2F63EC"/><stop offset="1" stop-color="#1A3FA8"/></linearGradient></defs>'

def glyph(scale=1.0):
    """Atril: hoja con acordes sobre la letra, repisa, pie y tres patas."""
    blue = BLUE
    soft = '#9DB3F0'
    parts = []
    # patas (detras de todo) y pie
    parts.append('<g stroke="#fff" stroke-linecap="round" stroke-width="15" fill="none">'
                 '<line x1="256" y1="392" x2="186" y2="452"/><line x1="256" y1="392" x2="326" y2="452"/>'
                 '<line x1="256" y1="392" x2="256" y2="458"/></g>')
    parts.append('<rect x="247" y="318" width="18" height="84" rx="9" fill="#fff"/>')
    # hoja
    parts.append('<rect x="146" y="92" width="220" height="214" rx="22" fill="#fff"/>')
    # acordes (barras fuertes) sobre la letra (lineas suaves)
    rows = [(124, 150, 34, 168), (176, 202, 56, 150), (228, 254, 40, 172)]
    for (yc, yl, wc, wl) in rows:
        parts.append('<rect x="176" y="%d" width="%d" height="17" rx="8.5" fill="%s"/>' % (yc, wc, blue))
        parts.append('<rect x="%d" y="%d" width="%d" height="17" rx="8.5" fill="%s"/>' % (176 + wc + 14, yc, 24, blue) if False else '')
        parts.append('<rect x="176" y="%d" width="%d" height="9" rx="4.5" fill="%s"/>' % (yl + 4, wl, soft))
    # segundo acorde en cada renglon, a distinta altura de la letra
    parts.append('<rect x="272" y="124" width="34" height="17" rx="8.5" fill="%s"/>' % blue)
    parts.append('<rect x="276" y="228" width="30" height="17" rx="8.5" fill="%s"/>' % blue)
    # repisa
    parts.append('<rect x="128" y="294" width="256" height="26" rx="13" fill="#fff"/>')
    return '<g transform="translate(256 256) scale(%s) translate(-256 -275)">%s</g>' % (scale, ''.join(parts))

def svg(size, kind):
    if kind == 'rounded':      # fondo azul con esquinas redondeadas
        bg = GRAD + '<rect width="512" height="512" rx="112" fill="url(#g)"/>'; g = glyph(1.0)
    elif kind == 'full':       # fondo azul sin esquinas (maskable, iOS)
        bg = GRAD + '<rect width="512" height="512" fill="url(#g)"/>'; g = glyph(0.88)
    elif kind == 'foreground': # solo el dibujo, fondo transparente
        bg = ''; g = glyph(0.8)
    elif kind == 'background':
        bg = GRAD + '<rect width="512" height="512" fill="url(#g)"/>'; g = ''
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="%d" height="%d">%s%s</svg>' % (size, size, bg, g)

OUT = [
    ('standalone/icons/icon-192.png', 192, 'rounded'),
    ('standalone/icons/icon-512.png', 512, 'rounded'),
    ('standalone/icons/icon-maskable-512.png', 512, 'full'),
    ('standalone/icons/apple-touch-icon.png', 180, 'full'),
    ('standalone/icons/favicon.png', 64, 'rounded'),
    ('assets/icon-only.png', 1024, 'full'),
    ('assets/icon-foreground.png', 1024, 'foreground'),
    ('assets/icon-background.png', 1024, 'background'),
]
with sync_playwright() as p:
    b = p.chromium.launch()
    for rel, size, kind in OUT:
        page = b.new_page(viewport={'width': size, 'height': size})
        page.set_content('<style>html,body{margin:0;background:transparent}</style>' + svg(size, kind))
        page.screenshot(path=str(root / rel), omit_background=True)
        page.close()
        print('ok', rel)
    b.close()
