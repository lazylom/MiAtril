# Mi Atril

**Mi Atril: tu cancionero libre y sin anuncios para tocar la guitarra.** Guardás tus canciones con los acordes sobre la letra y las leés desde el celular: transponé, poné el capo, cambiá entre cifrado hispano (Do, Re, Mi) e inglés (C, D, E), mirá cómo se toca cada acorde y exportá a PDF. Sin cuentas, sin servidor, sin rastreadores.

[English version](README.en.md)

| Biblioteca | Lector | Digitación | Modo oscuro |
|---|---|---|---|
| ![Biblioteca](screenshots/biblioteca.png) | ![Lector](screenshots/lector.png) | ![Digitación](screenshots/digitacion.png) | ![Modo oscuro](screenshots/lector-oscuro.png) |

## Qué hace

- **Acordes alineados sobre la letra**, con la letra ajustada al ancho de la pantalla para que no se corte nada.
- **Transposición** de a semitonos, **capo** con sugerencia de formas cómodas (★) y cambio entre **cifrado hispano e inglés**.
- **Sostenidos o bemoles, nunca mezclados.** Por defecto todo con sostenidos (Sib se muestra como La#); se puede cambiar en Ajustes.
- **Repertorios:** listas ordenadas de canciones (Más → Repertorios). Se arman, reordenan y tocan una tras otra con Anterior y Siguiente, y se agregan también desde el menú de cada canción. Van incluidos en el respaldo.
- **Lectura:** botón de pantalla completa (queda solo el texto y un círculo para salir; con doble toque se inicia o pausa el autoscroll), letra en dos columnas en pantallas anchas, metrónomo dentro de la canción y autoscroll desde 2 px/s para canciones muy lentas. El botón Atrás de Android vuelve a la pantalla anterior y solo cierra la app desde la biblioteca.
- **Metrónomo:** de 30 a 240 pulsos por minuto, compases 4/4, 3/4, 2/4, 6/8 y 5/4, acento en el primer pulso y botón para marcar el ritmo con toques. Se detiene al salir de la pantalla.
- **Apariencia:** tema automático, claro u oscuro; seis colores de acento y fondos Estándar, Papel o Negro (para pantallas OLED). Todas las combinaciones se verificaron con contraste mínimo 4,5:1.
- **Tablaturas:** se leen y se escriben dentro de la canción (bloque `{start_of_tab}` … `{end_of_tab}`, o líneas ASCII pegadas, que se detectan solas). Hay un editor con grilla para guitarra, Drop D, bajo y ukelele, con técnicas (h, p, /, \\, b, ~). No se transponen y el PDF las parte en compases si son anchas. La foto con IA también las transcribe y hay un botón para pedirle a la IA una tablatura aproximada (es una propuesta que hay que comprobar). No hay reproducción con sonido ni búsqueda de tablaturas en internet.
- **Afinador:** sección propia con guitarra (estándar, Drop D, medio tono y un tono abajo, DADGAD, Sol y Re abiertos), bajo, ukelele y cromático. La referencia de La4 se ajusta de 415 a 466 Hz, las notas pueden verse en Do Re Mi o C D E, y hay modo automático o de una cuerda, y nota de referencia. El audio se procesa en el dispositivo: no se guarda ni se envía.
- **Modo acordes:** tocá un acorde de la canción y se abre su digitación para guitarra, con 3 a 6 variantes comunes (posición abierta, cejillas de las formas de Mi, La, Do, Sol y Re, versiones fáciles de 4 cuerdas y acordes de potencia). Elegís una con las miniaturas y la app la recuerda para la tira y el PDF. Todas las formas de la canción aparecen al inicio o al final, como prefieras.
- **Autoscroll** con velocidad regulable, y la pantalla se mantiene encendida mientras lo usás. En pantalla completa hay un botón de pausa y reanudación debajo del de salir, y también se puede tocar dos veces el texto.
- **Completar con acordes:** pegás tu letra, la app te ayuda a buscar los acordes de esa canción en el navegador, pegás el texto de la página que elijas y los acordes se reubican sobre **tu** letra, aunque tenga palabras distintas (por ejemplo una versión adaptada). Funciona sin IA; la IA solo ayuda a reconocer la canción y a mejorar el resultado.
- **Compartir hacia Mi Atril:** desde el navegador u otra app, *Compartir → Mi Atril* manda el texto al asistente (en la web instalada como app y en el APK).
- **Exportar a PDF** (con los diagramas de acordes) y copiar como texto. Respaldo de toda la biblioteca en un archivo JSON.
- **Editor** con vista previa. Entiende acordes sobre la letra y también [ChordPro](https://www.chordpro.org/).
- **Movimiento cuidado:** las pantallas se deslizan con suavidad (el título de la canción viaja de la lista al lector), la hoja de acordes se abre con resorte y se cierra arrastrándola hacia abajo, y los botones responden al toque. Solo se animan propiedades baratas (`transform` y `opacity`) y todo se apaga si el sistema pide *reducir movimiento*.
- **Funciona sin conexión** y se instala como app.
- **IA opcional** (ver más abajo): pasar fotos de una canción a texto y buscar los acordes de una letra.

## Usarla

La versión web está en GitHub Pages: `https://TU-USUARIO.github.io/TU-REPOSITORIO/` (reemplazá por tu dirección cuando la publiques).

### Instalarla como app

- **Android (Chrome):** menú ⋮ → *Instalar app* o *Añadir a la pantalla de inicio*.
- **iPhone / iPad (Safari):** botón Compartir → *Añadir a pantalla de inicio*.
- **APK para Android:** en la sección *Releases* del repositorio hay un `MiAtril.apk`. Android pide permitir la instalación desde orígenes desconocidos. Si el APK está firmado con la clave del proyecto se puede actualizar encima; si dice «clave de prueba» en la release, desinstalar borra tus canciones, así que exportá un respaldo antes. No está en Google Play.

Una vez abierta la primera vez, la app queda guardada y funciona sin internet.

### Tus datos

Las canciones se guardan **solo en tu dispositivo** (almacenamiento del navegador o de la app). No hay servidor ni cuenta. Como el navegador puede borrar ese almacenamiento, exportá un respaldo de vez en cuando desde la sección *Respaldo* de la biblioteca.

## IA opcional, con tu propia API key

Dos funciones usan IA y **están apagadas hasta que pongas una API key** en *Ajustes de IA*. Podés usar **Anthropic (Claude), OpenAI, Google Gemini** o cualquier servidor **compatible con OpenAI** (OpenRouter, Groq, Ollama, LM Studio…):

- **Desde foto:** sacás una foto o captura de una canción (con o sin acordes) y la pasa a texto con los acordes alineados.
- **Buscar acordes con IA:** pegás solo la letra; identifica la canción, busca los acordes en la web y te propone la letra con los acordes y separada en estrofas. Siempre es una **propuesta para revisar de oído**: puede equivocarse y, si no encuentra acordes confiables, no los inventa.

Cómo funciona y qué tener en cuenta:

- La clave se guarda **solo en tu dispositivo** y se envía únicamente al proveedor elegido (`api.anthropic.com`, `api.openai.com`, `generativelanguage.googleapis.com` o la dirección que pongas), junto con la foto o la letra que quieras procesar. No pasa por ningún servidor del proyecto.
- El uso se cobra a tu cuenta del proveedor. No uses tu clave en dispositivos compartidos.
- La búsqueda web está disponible con Anthropic, OpenAI y Gemini (hay que tenerla habilitada en tu cuenta); con servidores compatibles no existe y los acordes salen de la memoria del modelo, así que la app avisa que hay que revisarlos. Si tu modelo no lee imágenes, el botón *Desde foto* no aparece.
- Los nombres de modelo cambian seguido: se pueden editar y hay un botón *Probar conexión*. Las claves y el soporte de cada proveedor se probaron solo con respuestas simuladas, no con cuentas reales.
- En claude.ai (el Artifact) la IA es siempre Claude, con tu cuenta, sin clave.
- Usá la IA solo con material que tengas derecho a copiar para tu uso personal.

### Completar con acordes (letra → canción → acordes)

La app no descarga páginas de acordes por su cuenta: eso se hace en tu navegador y copiás vos el texto. Así los acordes salen de una fuente real y no de la memoria de un modelo.

1. **Tu letra:** pegala y escribí título y artista, o (con IA) tocá *Reconocer con IA*.
2. **Buscar acordes:** abre una búsqueda en DuckDuckGo en otra pestaña. Elegí una página y copiá el texto con los acordes.
3. **Pegar acordes:** pegá ese texto (acordes sobre la letra, o ChordPro).
4. **Revisar:** la app muestra tu letra y el resultado lado a lado. Si tu letra coincide con la de la fuente, cada acorde cae en la misma sílaba; si es distinta pero con las mismas líneas, se reparten por posición, y si hay diferencias lo avisa. Nunca cambia tus palabras ni inventa acordes. Podés editar el resultado y usarlo como canción nueva.

### IA local (sin enviar nada a internet)

En *Ajustes de IA → Compatible con OpenAI* hay botones con las direcciones de **Ollama** (`http://localhost:11434/v1`) y **LM Studio** (`http://localhost:1234/v1`). En Ollama hay que permitir el acceso desde la página con la variable `OLLAMA_ORIGINS` (por ejemplo `OLLAMA_ORIGINS=*`) y descargar un modelo; los nombres de modelo de los botones son solo sugerencias. Sirve para ordenar texto y reubicar acordes, no para recordar canciones ni leer fotos (eso exige un modelo con visión). Esta ruta se probó solo con respuestas simuladas; en el APK, un servidor de otra computadora por `http` puede estar bloqueado.

## Publicar tu propia copia

1. Hacé un *fork* o subí este repositorio a tu cuenta de GitHub.
2. **Web:** *Settings → Pages → Build and deployment → Source: **GitHub Actions***. Desde ahí, cada cambio en `main` publica la web solo (workflow *Publicar la web*). Si preferís el modo simple, *Deploy from a branch → `main` / `/docs`* también funciona.
3. **APK:** pestaña *Actions → APK de Android → Run workflow*, o publicá una release (o subí una etiqueta con `git tag v1.1.0 && git push --tags`) y el APK queda en *Releases*, con su archivo `.sha256` y las notas generadas. Para adjuntarlo a una release ya creada, corré el workflow a mano y escribí su etiqueta en el campo *tag*.

### Firmar el APK con tu propia clave (para poder actualizar sin perder canciones)

Sin firma propia, cada APK sale con una clave de prueba distinta: Android no deja instalarlo encima del anterior y, al desinstalar, se pierden las canciones. Para evitarlo, una sola vez:

1. En tu computadora, creá la clave (guardá el archivo y las contraseñas en un lugar seguro; **si la perdés no vas a poder publicar actualizaciones de la misma app**):
   ```
   keytool -genkeypair -v -keystore miatril.jks -alias miatril -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Convertila a texto: `base64 -w0 miatril.jks` (en macOS: `base64 -i miatril.jks`).
3. En GitHub: *Settings → Secrets and variables → Actions → New repository secret*, y creá cuatro:
   `KEYSTORE_BASE64` (el texto del paso 2), `KS_PASS` (contraseña del almacén), `KS_ALIAS` (`miatril`) y `KS_KEY_PASS` (contraseña de la clave; si dejaste la misma, repetila).
4. **Nunca subas `miatril.jks` al repositorio** (`.gitignore` ya ignora `*.jks`).

El workflow detecta los secretos solo. En el resumen de cada ejecución aparece la huella SHA-256 del certificado: debe ser siempre la misma.

### Publicar una versión nueva

1. Subí el número en `package.json` (por ejemplo `1.1.0`) y anotá los cambios en `CHANGELOG.md`.
2. Corré `python3 build.py` y subí también `docs/`.
3. Creá la release con la etiqueta `v1.1.0` (igual al número de `package.json`). El workflow toma la versión de la etiqueta, la muestra en *Más → Acerca de* y la usa como versión de Android.

### Aviso de versión nueva dentro de la app

Poné tu `usuario/repositorio` en `project.json` (`{"repo": "tu-usuario/tu-repo"}`) y regenerá con `python3 build.py`. En *Más* aparece *Buscar actualizaciones*, que consulta la última release en GitHub solo cuando se toca el botón. Con `repo` vacío no hay botón y la app no hace ninguna consulta.

Si cambiás el código, regenerá la web con `python3 build.py` y subí también la carpeta `docs/` (la integración continua avisa si quedó desactualizada).

## Desarrollo

No hay dependencias de ejecución: el código es JavaScript sin bibliotecas.

```
app.src.html        interfaz (HTML, CSS y JS de la app)
lib/chords.js       acordes: lectura, transposición, capo, importar texto, ChordPro
lib/diagrams.js     digitaciones de guitarra (verificadas nota por nota en las pruebas)
lib/tuner.js        afinador: detección de tono (NSDF), notas, afinaciones y timbre de referencia
lib/metro.js        metrónomo: tempos, compases y marcar el ritmo
lib/sets.js         repertorios: listas ordenadas de canciones
lib/tab.js          editor y formato de tablaturas (grilla, ASCII, ida y vuelta exacta)
lib/pdf.js          generador de PDF propio
support.json        enlaces de apoyo opcionales (lista vacía = la sección no aparece)
standalone/         puente de la versión independiente: IA con API key, service worker, manifest, íconos
build.py            arma docs/ (web) y dist/ (pruebas)
tests/              pruebas
docs/               web publicada (generada: no editar a mano)
```

```bash
python3 build.py                 # genera docs/ y dist/
npm test                         # lógica: acordes, digitaciones y PDF (necesita qpdf y poppler-utils)
```

Las pruebas de interfaz (`tests/ui.test.js`, `ui2`, `ai*`, `standalone`) usan [Playwright](https://playwright.dev/): `npm i --no-save playwright && npx playwright install chromium`, y luego `node tests/ui.test.js`. Las de IA usan una API simulada; no gastan saldo.

## Apoyar el proyecto

Si querés aportar a este proyecto: [ko-fi.com/lazylom](https://ko-fi.com/lazylom). Es voluntario y la app funciona igual sin aportar.

Mi Atril es gratis y lo seguirá siendo. Si querés ofrecer una forma de aportar en tu copia, completá `support.json` con enlaces `https` (por ejemplo Ko-fi, Liberapay o GitHub Sponsors) y `.github/FUNDING.yml`. Con la lista vacía no se muestra nada. Los pagos ocurren en el sitio de cada plataforma, nunca dentro de la app. Si publicás en Google Play, revisá antes su política de pagos sobre enlaces externos de donación.

## Contenido y límites

- **El repositorio no incluye ni va a incluir un catálogo de canciones.** Los ejemplos son canciones tradicionales. Las letras y los acordes de la mayoría de las canciones tienen derechos de autor: cada persona usa sus propias canciones.
- Por la misma razón, el proyecto **no incluye extractores ni descargadores** de otros sitios.
- Las digitaciones son para guitarra en afinación estándar. Para acordes poco comunes se muestra una forma aproximada y se avisa.
- Sin anuncios ni rastreadores, y así se pretende mantener.

## Licencia

Software libre bajo la [GNU General Public License v3.0 o posterior](LICENSE). Podés usarlo, estudiarlo, modificarlo y compartirlo; las versiones modificadas que distribuyas deben seguir siendo libres bajo la misma licencia.
