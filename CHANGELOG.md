# Cambios

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Versionado `X.Y.Z`.

## [1.2.1]
### Corregido
- Con Gemini gratis, «Buscar acordes/tablatura con IA» fallaba al instante con «cupo agotado» aunque importar fotos funcionara: la búsqueda web es una herramienta aparte que los planes gratis suelen rechazar. Ahora, si la rechaza, la app reintenta sin búsqueda, avisa que la respuesta sale de la memoria del modelo y no insiste en esa sesión.
- Cuando el cupo sí está agotado, el aviso muestra el mensaje real del proveedor.

## [1.2.0]
### Agregado
- **Completar con acordes**: asistente de 4 pasos (letra → canción → buscar → pegar acordes → revisar) que reubica los acordes de una página sobre tu letra, con o sin IA.
- **Compartir hacia Mi Atril** (PWA instalada y APK): el texto compartido entra al asistente.
- Botones de **Ollama**, **LM Studio** y **OpenRouter** en Ajustes de IA.
### Corregido
- En pantalla completa el autoscroll se frenaba solo y el doble toque no lo reanudaba. Ahora hay un botón de pausa/reanudar debajo del de salir. En pantalla completa, tocar un acorde ya no abre su digitación.

## [1.1.0]
### Agregado
- Número de versión en *Más → Acerca de* y botón opcional *Buscar actualizaciones* (se activa con `project.json`).
- Aviso de respaldo en la biblioteca si pasaron 30 días (o nunca se hizo uno), con «Más tarde».
- La app pide almacenamiento persistente al navegador para que no borre las canciones.
- APK firmado con la clave propia del proyecto (secretos de GitHub), con `versionCode`/`versionName` automáticos, archivo `.sha256` y notas de release generadas.
- Publicación automática de la web en GitHub Pages.

## [1.0.0]
- Primera versión: acordes con transposición y capo, digitaciones, afinador, metrónomo, tablaturas, repertorios, temas, lectura a pantalla completa y en dos columnas, importación con IA (clave propia) y exportación a PDF.
