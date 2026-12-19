# TASKS: Proyecto base

**Especificación:** [SPEC.md](SPEC.md), aprobada el 18 de diciembre de 2026  
**Plan:** [PLAN.md](PLAN.md), aprobado el 18 de diciembre de 2026  
**Implementación:** autorizada para T-01 a T-04 el 18 de diciembre de 2026

Cada tarea usa su propia rama desde `develop` y un solo commit. Se marca como hecha solo después de
cumplir su validación. «Los tres comandos» son `assembleDebug`, `testDebugUnitTest` y `lintDebug`.

## Tareas

- [x] **T-01. Proyecto que compila** · rama `chore/android-project`
  - **Objetivo:** tener una app nativa mínima que compile con las versiones del plan.
  - **Alcance:** wrapper y archivos de Gradle, catálogo de versiones, `.gitattributes`, manifiesto, Hilt, Navigation3 con la ruta `Home`, una pantalla mínima con el nombre de la app y una prueba de esa pantalla. Actualiza el estado y los comandos en `AGENTS.md` y `README.md`.
  - **Depende de:** nada.
  - **Criterios:** base de CA-01, CA-09 y CA-10.
  - **Validación:** los tres comandos terminan bien y corre al menos una prueba. Si cambia alguna versión, se actualiza el plan.
  - **Resultado (18 de diciembre de 2026):** los tres comandos terminan bien y pasan 2 pruebas: la pantalla, y la actividad completa con Hilt y Navigation3. Lint no da errores; quedan avisos por el ícono, que llega en T-02, y por versiones más nuevas que el plan descarta. Se compila con la copia firmada de `aapt2`, como explica el plan. Falta probarla en el teléfono (T-04).

- [x] **T-02. Pantalla principal** · rama `feature/home-screen`
  - **Objetivo:** mostrar el estado del asistente y el botón grande con el aspecto acordado.
  - **Alcance:** tema oscuro, tipografía, ícono, textos en español, `AssistantStatus`, `HomeUiState`, `HomeViewModel` y `HomeContent`. El botón existe, pero su aviso llega en T-03.
  - **Depende de:** T-01.
  - **Criterios:** CA-02, CA-03, CA-05 y CA-08, en la computadora.
  - **Validación:** pruebas escritas primero para el texto de estado, la etiqueta y el tamaño del botón, el texto a 2× y el contraste. Los tres comandos terminan bien.
  - **Resultado (18 de diciembre de 2026):** los tres comandos terminan bien en una copia limpia y pasan 8 pruebas. El botón ocupa todo el ancho y mide al menos 240 dp de alto. Se revisaron capturas generadas en la computadora con el tamaño del moto g200, con texto a 2× y en una pantalla chica. El botón todavía no responde al toque: llega en T-03. Falta probarla en el teléfono (T-04).

- [x] **T-03. Aviso escrito y hablado** · rama `feature/unavailable-notice`
  - **Objetivo:** que el botón avise «Todavía no puedo conversar» en pantalla y con voz.
  - **Alcance:** `NoticeSpeaker`, `SystemNoticeSpeaker`, `SpanishVoiceSelector`, su unión con Hilt, el aviso en pantalla y el silencio al salir. Agrega las piezas nuevas a `docs/02-arquitectura.md`.
  - **Depende de:** T-02.
  - **Criterios:** CA-04 y CA-07, en la computadora.
  - **Validación:** pruebas escritas primero para estos casos, y los tres comandos terminan bien:
    - un toque muestra y dice el aviso;
    - cinco toques no acumulan avisos;
    - un toque antes de que la voz esté lista dice un solo aviso;
    - salir de la pantalla calla la voz;
    - sin voz en español, o con una voz que falla, queda el aviso escrito.
  - **Resultado (18 de diciembre de 2026):** los tres comandos terminan bien en una copia limpia y pasan 26 pruebas. El estado pasó a decir «La charla todavía no está disponible», para no repetir la frase del aviso en la misma pantalla. La voz solo se probó simulada: falta escucharla en el teléfono (T-04).

- [x] **T-04. Validación y cierre** · rama `chore/step-00-validation`
  - **Objetivo:** comprobar los diez criterios y dejar los documentos al día.
  - **Alcance:** copia limpia, pruebas en el teléfono y registro de evidencias en este archivo. Los errores que aparezcan se corrigen en una tarea propia.
  - **Depende de:** T-03, y de que la persona instale la versión de depuración.
  - **Criterios:** CA-01 a CA-10.
  - **Validación:** la tabla de abajo completa y el «Listo cuando» del paso 0 cumplido.
  - **Resultado (18 de diciembre de 2026):** los diez criterios están cumplidos y el paso 0 queda cerrado. No aparecieron errores.

## Prueba en el teléfono

La hace la persona con la versión de T-03 instalada en el moto g200. Las capturas no se suben al repositorio.

1. Buscar «Baqueano» en el menú de apps y abrirla (CA-01).
2. Tocar el botón: leer y escuchar el aviso (CA-04).
3. Tocarlo cinco veces seguidas: no tiene que repetirse de más (CA-04).
4. Tocarlo y salir enseguida: tiene que callarse (CA-04).
5. Cambiar de app y volver. Después cerrarla desde recientes y reabrirla (CA-06).
6. Poner el texto del sistema al máximo, revisar la pantalla y restaurar el ajuste (CA-05).
7. Ver la app con el sistema en claro y en oscuro, y restaurar el ajuste (CA-08).

**Resultado:** la persona instaló la versión 0.1.0 (commit `5dc892e`) en el moto g200 e informó que los siete puntos salieron bien. No se guardaron capturas. Después de la prueba se comprobó que la app está instalada y que el tamaño del texto volvió a su valor normal.

## Evidencias

| Criterio | Resultado | Evidencia |
| --- | --- | --- |
| CA-01 | Cumplido | Prueba en el teléfono, punto 1 |
| CA-02 | Cumplido | `HomeContentTest`: `says in words that it cannot talk yet` |
| CA-03 | Cumplido | `HomeContentTest`: `talk button explains its purpose without seeing the screen` y `talk button is large` |
| CA-04 | Cumplido | `HomeViewModelTest`, `SystemNoticeSpeakerTest` y `MainActivityTest`: aviso escrito y hablado, sin acumulación, silencio al salir. Prueba en el teléfono, puntos 2 a 4 |
| CA-05 | Cumplido | `HomeContentTest`: `nothing is cut off with the largest text on a small screen`. Prueba en el teléfono, punto 6 |
| CA-06 | Cumplido | Prueba en el teléfono, punto 5 |
| CA-07 | Cumplido | `SpanishVoiceSelectorTest`: `finds nothing without a Spanish voice`. `SystemNoticeSpeakerTest`: `stays silent instead of reading Spanish with another voice`. `MainActivityTest`: `the talk button says in writing that it cannot talk yet`, sin voces instaladas |
| CA-08 | Cumplido | `ContrastTest`: `every text color reaches 7 to 1 against its background`. Prueba en el teléfono, punto 7 |
| CA-09 | Cumplido | `testDebugUnitTest` en una copia limpia de `5dc892e`: 26 pruebas, ninguna falla |
| CA-10 | Cumplido | `lintDebug` en la misma copia: sin errores y 2 avisos por versiones de Kotlin que el plan descarta |
