# Cómo colaborar

Gracias por querer sumar. Reglas del proyecto:

1. **Sin catálogo ni extractores.** No se aceptan canciones con derechos de autor, ni código que descargue o copie contenido de otros sitios. Los ejemplos deben ser tradicionales o de dominio público.
2. **Sin anuncios ni rastreadores**, ni dependencias que los traigan.
3. **Sin dependencias de ejecución**: la app es JavaScript sin bibliotecas. Una dependencia nueva necesita una buena razón.
4. **Cambios con pruebas.** La lógica (`lib/`) se prueba con `npm test`. Si tocás la interfaz, corré también las pruebas de Playwright.
5. **Regenerá `docs/`** con `python3 build.py` antes de subir.
6. Lo que aportes se publica bajo la misma licencia (GPL-3.0 o posterior).
7. **Movimiento con criterio.** Animá solo `transform` y `opacity`, con entradas de 200 a 320 ms y salidas más cortas. Todo movimiento nuevo debe quedar dentro de `@media (prefers-reduced-motion: no-preference)` y tener prueba en `tests/motion.test.js`.
8. **Versiones.** El número vive en `package.json`. Al publicar, subilo, anotá los cambios en `CHANGELOG.md` y usá la misma versión en la etiqueta (`vX.Y.Z`).
9. **Nunca subas claves de firma** (`*.jks`, contraseñas). Van solo en los *secrets* de GitHub.
