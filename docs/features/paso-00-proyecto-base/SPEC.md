# SPEC: Proyecto base

**Paso de la guía:** [Paso 0. Proyecto base](../../03-guia-de-avance.md#paso-0-proyecto-base)  
**Estado:** Aprobada <!-- Borrador | En revisión | Aprobada -->

<!-- PARA LA PERSONA
Copia esta plantilla como docs/features/<paso>/SPEC.md.
Pide al agente que la complete contigo usando MOBILE_GUIDELINES.md.
SPEC.md define qué debe cumplirse; PLAN.md desarrolla cómo implementarlo;
TASKS.md organiza los pasos de ejecución.
-->

<!-- PARA EL AGENTE
- Lee las instrucciones del proyecto, el paso correspondiente de
  03-guia-de-avance.md, 04-seguridad.md y MOBILE_GUIDELINES.md. Inspecciona el
  repositorio para comprobar el comportamiento actual. Si falta la guía, pide su ubicación.
- Completa esta spec con la persona: investiga lo comprobable y consulta las
  decisiones pendientes. Haz pocas preguntas por vez y actualiza las respuestas.
- No inventes requisitos ni exclusiones. Distingue propuestas de decisiones
  confirmadas y marca como PENDIENTE lo que aún no esté resuelto.
- Aplica las consideraciones mobile relevantes sin ampliar el alcance automáticamente.
- No incluyas diseño de clases, tablas, componentes, archivos o algoritmos:
  esos detalles pertenecen a PLAN.md. Sí registra restricciones explícitas del pedido.
- Mantén el documento breve y proporcional a la funcionalidad. Conserva los comentarios.
- Un documento completo no está aprobado automáticamente. Solicita aprobación
  antes de marcarlo como Aprobada. No implementes durante esta etapa.
-->

## Qué construimos y para quién

<!-- Qué necesidad resolvemos, quién tiene esa necesidad y qué podrá hacer.
Describe el objetivo en lenguaje de producto. -->

Una app Android nativa que se instala, se abre y muestra la pantalla principal de Baqueano: en qué
estado está el asistente y un botón grande, que más adelante abrirá la charla.

En este paso la usa quien desarrolla, para tener una base comprobada sobre la que construir el resto.
La pantalla ya tiene que servirles a las personas a las que apunta el producto: botón fácil de
encontrar, textos grandes y etiquetas claras.

## Situación actual

<!-- Comportamiento actual relevante, limitación que queremos resolver y
comportamientos existentes que deben conservarse. No describas la arquitectura. -->

Comprobado el 18 de diciembre de 2026:

- El repositorio tiene solo documentos. No hay código ni comportamiento que conservar.
- El teléfono de prueba es un moto g200 5G con Android 12 (API 31), pantalla de 1080 × 2460 y sistema en inglés.
- La versión anterior de Baqueano no está instalada y no hay servicios de accesibilidad activos. El punto 4 del paso en la guía ya está cumplido.
- La computadora tiene Android Studio, JDK 17 y las plataformas de Android 35 y 37.

## Dentro del alcance

<!-- Requisitos concretos, con identificadores estables para vincularlos a
criterios, decisiones del plan y tareas. -->

- **RF-01:** La app se instala en el teléfono de prueba con el nombre «Baqueano» y se abre desde el menú de apps.
- **RF-02:** La pantalla principal muestra el estado del asistente con texto, no solo con color. En este paso hay un único estado: todavía no se puede conversar.
- **RF-03:** La pantalla principal tiene un botón grande para hablar, identificable sin ver la pantalla.
- **RF-04:** Al tocar el botón, la app avisa «Todavía no puedo conversar», escrito en pantalla y dicho con la voz del sistema.
- **RF-05:** La app tiene un tema oscuro único, de alto contraste, y un ícono propio y simple.
- **RF-06:** Las pruebas automáticas se ejecutan con un solo comando, y otro revisa la calidad del código.

## Fuera de alcance

<!-- Exclusiones acordadas, no deducidas por el agente. Si no hay exclusiones
adicionales, indícalo tras revisarlo con la persona. -->

Se desprende del orden de la guía:

- Servicio de accesibilidad y lectura de pantalla (paso 1).
- Acciones sobre otras apps (paso 2), y botón PARAR y confirmaciones (paso 3).
- Backend, agente y charla por voz (pasos 4 a 6).
- Pedir permisos: ninguna función de este paso los necesita.

## Flujo de usuario

<!-- Cómo se inicia, qué hace el usuario y qué resultado obtiene.
Incluye lo que dice la persona, lo que responde Baqueano, las apps que se
operan y las alternativas relevantes. -->

1. La persona abre Baqueano desde el menú de apps.
2. Ve la pantalla principal, con el estado y el botón grande.
3. Toca el botón. Baqueano dice y muestra: «Todavía no puedo conversar».
4. Sale con el gesto de volver o de inicio. Al regresar encuentra la misma pantalla.

## Datos y reglas de negocio

<!-- Información que necesita el usuario, campos obligatorios, validaciones,
límites y reglas como destinatarios ambiguos o fechas habladas. Describe
significado y comportamiento, sin diseñar clases, DTO ni almacenamiento. -->

- La app no pide, guarda ni envía datos.
- El estado nunca promete algo que la app no hace: no puede decir «Escuchando» si no escucha.
- Todos los textos y avisos están en español rioplatense, aunque el sistema esté en inglés.
- El aviso hablado usa una voz en español del teléfono, con preferencia por la de Argentina si está instalada.

## Acciones y confirmaciones

<!-- Aplica 04-seguridad.md. Una fila por cada acción que la función ejecuta en el
teléfono. Si no ejecuta ninguna, escribe No aplica. Una regla distinta a la de
ese documento es una decisión a confirmar con la persona. -->

No aplica: en este paso la app no ejecuta acciones en el teléfono ni lee otras apps.

## Comportamiento mobile y casos alternativos

<!-- Adapta la tabla usando MOBILE_GUIDELINES.md. Añade escenarios relevantes.
Marca No aplica con su motivo cuando corresponda. No presupongas soporte offline
ni conservación de todo el estado. Expresa resultados, no mecanismos técnicos. -->

| Situación | Comportamiento esperado |
| --- | --- |
| Carga o acción en curso | No aplica: no hay operaciones que esperar. |
| Sin datos | No aplica: no se muestran datos. |
| Pedido ambiguo o que no se entiende | No aplica: todavía no recibe pedidos. |
| La persona interrumpe o corrige | No aplica: todavía no hay charla. |
| «Pará» o botón PARAR | No aplica: llega en el paso 3. |
| Silencio o un no ante una confirmación | No aplica: no hay confirmaciones. |
| La otra app cambia, tarda o no expone un control | No aplica: no opera otras apps. |
| App no instalada o bloqueada | No aplica: no opera otras apps. |
| No se puede comprobar el resultado | No aplica: no ejecuta acciones. |
| Error o espera excesiva | Si el teléfono no tiene una voz en español o la voz falla, el aviso se muestra igual en pantalla. La app no muestra una pantalla en blanco ni se cierra sola. |
| Sin conexión, o backend apagado | Funciona igual: la app no usa la red. |
| Permiso o servicio de accesibilidad desactivado | Funciona igual: no necesita ninguno. |
| Cancelar o volver atrás | Volver desde la pantalla principal sale de la app. |
| Pasar a segundo plano y regresar | Si estaba hablando, se calla. Al volver se ve la misma pantalla. |
| Recrear la pantalla | Se ve la misma pantalla. Girar el teléfono no la cambia: es solo vertical. |
| Reabrir después de terminarse el proceso | Abre en la pantalla principal. |
| Otros puntos aplicables de la guía | Con el texto del sistema al máximo, el estado y el botón se leen completos. Tocar varias veces seguidas no acumula avisos: el último reemplaza al anterior. |

**Puntos de la guía no aplicables y motivo:** charla por voz, interrupción, control de otras apps, acciones delicadas, comprobación, modelos de IA, backend, conectividad, permisos y segundo plano, porque sus funciones llegan en los pasos 1 a 7. Persistencia y formularios, porque no existen en este paso.

## Restricciones del pedido

<!-- Condiciones ya impuestas: compatibilidad, límites de alcance, requisitos
de accesibilidad o rendimiento medibles, o una tecnología expresamente exigida.
Ejemplo: operar WhatsApp desde su interfaz es una restricción; cómo se encuentra
el botón va en PLAN.md.
No conviertas una preferencia del agente en una restricción. -->

- Android nativo con Kotlin y Jetpack Compose, un solo módulo `app` y paquete `dev.baqueano.app`.
- Hilt, Navigation3 y Android lint quedan configurados desde este paso, según [AGENTS.md](../../../AGENTS.md).
- Versión mínima: Android 12 (API 31), la del teléfono de prueba.
- Orientación solo vertical.
- La persona compila e instala el APK en su teléfono.

## Criterios de aceptación

<!-- Resultados observables que permitan decidir si se cumple cada requisito.
Parte del Listo cuando del paso en la guía e incluye los casos alternativos
acordados. Cuando intervenga un modelo, indica cuántos intentos de cuántos deben
salir bien. No uses Funciona correctamente.
Repite el formato según sea necesario. -->

- **CA-01 · RF-01:** Dado el teléfono de prueba sin la app, cuando se instala el APK y se toca su ícono, entonces se abre la pantalla principal y el nombre visible es «Baqueano».
- **CA-02 · RF-02:** Dada la pantalla principal, cuando se abre, entonces un texto dice que todavía no se puede conversar.
- **CA-03 · RF-03:** Dada la pantalla principal, cuando se revisa el botón, entonces tiene una etiqueta que explica para qué sirve y un área táctil de al menos 120 × 120 dp.
- **CA-04 · RF-04:** Dada la pantalla principal, cuando se toca el botón, entonces se lee y se escucha «Todavía no puedo conversar». Si se toca cinco veces seguidas, no quedan avisos acumulados. Si se sale de la app, la voz se calla.
- **CA-05 · RF-02, RF-03:** Dado el tamaño de texto del sistema al máximo, cuando se abre la app, entonces el estado y el botón se ven completos, con desplazamiento si hace falta.
- **CA-06 · RF-01:** Dada la app abierta, cuando se pasa a otra app y se vuelve, o se cierra desde recientes y se reabre, entonces aparece la pantalla principal sin errores.
- **CA-07 · RF-04:** Dado un teléfono sin voz en español disponible, cuando se toca el botón, entonces el aviso aparece en pantalla y la app sigue funcionando.
- **CA-08 · RF-05:** Dada la pantalla principal, cuando se mide el contraste, entonces los textos tienen al menos 7:1 contra su fondo, con el sistema en claro o en oscuro.
- **CA-09 · RF-06:** Dado el repositorio recién descargado en una computadora con el entorno preparado, cuando se ejecuta el comando de pruebas, entonces corre al menos una prueba de la pantalla principal y todas pasan.
- **CA-10 · RF-06:** Dado el proyecto, cuando se ejecuta la revisión de calidad, entonces termina sin errores.

## Cómo se comprueba el comportamiento

<!-- Una fila por criterio: escenario y resultado que debemos comprobar.
La selección de tests, herramientas, comandos y evidencias se desarrolla en PLAN.md.
No marques los criterios como superados durante la especificación. -->

| Criterio | Condiciones y pasos | Resultado esperado |
| --- | --- | --- |
| CA-01 | Instalar en el moto g200 y abrir desde el menú | Se abre la pantalla principal, con el nombre «Baqueano» en el menú |
| CA-02 | Abrir la app y leer el estado | Dice que todavía no se puede conversar |
| CA-03 | Revisar la etiqueta y el tamaño del botón | Etiqueta clara y 120 × 120 dp o más |
| CA-04 | Tocar una vez; tocar cinco veces seguidas; tocar y salir de la app | Un aviso claro, sin acumulación, que se calla al salir |
| CA-05 | La persona pone el texto al máximo, abre la app y después restaura el ajuste | Nada cortado ni inaccesible |
| CA-06 | Cambiar de app y volver; cerrar desde recientes y reabrir | Pantalla principal, sin cierres inesperados |
| CA-07 | Simular que no hay voz en español y tocar el botón | Aviso escrito, sin cierre |
| CA-08 | Medir los colores del tema y abrir la app con el sistema en claro y en oscuro | 7:1 o más, y el mismo aspecto en los dos |
| CA-09 | Ejecutar el comando de pruebas en una copia limpia | Todas pasan y hay al menos una |
| CA-10 | Ejecutar la revisión de calidad | Sin errores |

## Decisiones pendientes

<!-- Al resolverlas, actualiza las secciones afectadas. Escribe Ninguna cuando
no queden pendientes funcionales ni restricciones por decidir. -->

Ninguna.

<!-- ANTES DE SOLICITAR APROBACIÓN
Comprueba que el alcance está acordado, los flujos son coherentes, los puntos
mobile relevantes están cubiertos y cada requisito tiene criterios comprobables.
Resuelve las dudas y los marcadores pendientes. Mantén el diseño técnico en PLAN.md.
-->
