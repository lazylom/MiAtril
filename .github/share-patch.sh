#!/usr/bin/env bash
# Agrega (apply) o quita (revert) la funcion "Compartir -> Mi Atril" del proyecto Android generado por Capacitor.
# Uso: bash .github/share-patch.sh apply|revert   (desde la raiz del repositorio)
set -euo pipefail
JAVA_DIR=android/app/src/main/java/app/miatril
MANIFEST=android/app/src/main/AndroidManifest.xml
case "${1:-}" in
  apply)
    [ -d "$JAVA_DIR" ] || { echo "No existe $JAVA_DIR"; exit 1; }
    cp "$JAVA_DIR/MainActivity.java" "$JAVA_DIR/MainActivity.java.orig"
    cp "$MANIFEST" "$MANIFEST.orig"
    cp .github/android/MainActivity.java "$JAVA_DIR/MainActivity.java"
    cp .github/android/MiAtrilSharePlugin.java "$JAVA_DIR/MiAtrilSharePlugin.java"
    # filtro de intents dentro de la primera <activity>
    python3 - "$MANIFEST" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
flt = '''
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/plain" />
            </intent-filter>
        '''
i = s.index("</activity>")
assert "android.intent.action.SEND" not in s, "el manifiesto ya tiene un filtro SEND"
open(p, "w", encoding="utf-8").write(s[:i] + flt + s[i:])
PY
    grep -q "android.intent.action.SEND" "$MANIFEST"
    echo "Compartir: aplicado"
    ;;
  revert)
    [ -f "$JAVA_DIR/MainActivity.java.orig" ] && mv "$JAVA_DIR/MainActivity.java.orig" "$JAVA_DIR/MainActivity.java"
    [ -f "$MANIFEST.orig" ] && mv "$MANIFEST.orig" "$MANIFEST"
    rm -f "$JAVA_DIR/MiAtrilSharePlugin.java"
    echo "Compartir: quitado"
    ;;
  *) echo "uso: $0 apply|revert"; exit 2 ;;
esac
