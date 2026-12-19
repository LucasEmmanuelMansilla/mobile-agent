# SPEC: [nombre de la funcionalidad]

**Paso de la guía:** [número y nombre, según 03-guia-de-avance.md]
**Estado:** Borrador <!-- Borrador | En revisión | Aprobada -->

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

[PENDIENTE]

## Situación actual

<!-- Comportamiento actual relevante, limitación que queremos resolver y
comportamientos existentes que deben conservarse. No describas la arquitectura. -->

[PENDIENTE]

## Dentro del alcance

<!-- Requisitos concretos, con identificadores estables para vincularlos a
criterios, decisiones del plan y tareas. -->

- **RF-01:** [PENDIENTE]
- **RF-02:** [PENDIENTE]

## Fuera de alcance

<!-- Exclusiones acordadas, no deducidas por el agente. Si no hay exclusiones
adicionales, indícalo tras revisarlo con la persona. -->

- [PENDIENTE]

## Flujo de usuario

<!-- Cómo se inicia, qué hace el usuario y qué resultado obtiene.
Incluye lo que dice la persona, lo que responde Baqueano, las apps que se
operan y las alternativas relevantes. -->

1. [PENDIENTE]
2. [PENDIENTE]
3. [PENDIENTE]

## Datos y reglas de negocio

<!-- Información que necesita el usuario, campos obligatorios, validaciones,
límites y reglas como destinatarios ambiguos o fechas habladas. Describe
significado y comportamiento, sin diseñar clases, DTO ni almacenamiento. -->

- [PENDIENTE]

## Acciones y confirmaciones

<!-- Aplica 04-seguridad.md. Una fila por cada acción que la función ejecuta en el
teléfono. Si no ejecuta ninguna, escribe No aplica. Una regla distinta a la de
ese documento es una decisión a confirmar con la persona. -->

| Acción | Sola, confirma o prohibida | Qué dice al confirmar | Cómo se comprueba |
| --- | --- | --- | --- |
| [PENDIENTE] | [PENDIENTE] | [PENDIENTE] | [PENDIENTE] |

## Comportamiento mobile y casos alternativos

<!-- Adapta la tabla usando MOBILE_GUIDELINES.md. Añade escenarios relevantes.
Marca No aplica con su motivo cuando corresponda. No presupongas soporte offline
ni conservación de todo el estado. Expresa resultados, no mecanismos técnicos. -->

| Situación | Comportamiento esperado |
| --- | --- |
| Carga o acción en curso | [PENDIENTE] |
| Sin datos | [PENDIENTE] |
| Pedido ambiguo o que no se entiende | [PENDIENTE] |
| La persona interrumpe o corrige | [PENDIENTE] |
| «Pará» o botón PARAR | [PENDIENTE] |
| Silencio o un no ante una confirmación | [PENDIENTE] |
| La otra app cambia, tarda o no expone un control | [PENDIENTE] |
| App no instalada o bloqueada | [PENDIENTE] |
| No se puede comprobar el resultado | [PENDIENTE] |
| Error o espera excesiva | [PENDIENTE] |
| Sin conexión, o backend apagado | [PENDIENTE] |
| Permiso o servicio de accesibilidad desactivado | [PENDIENTE] |
| Cancelar o volver atrás | [PENDIENTE] |
| Pasar a segundo plano y regresar | [PENDIENTE] |
| Recrear la pantalla | [PENDIENTE] |
| Reabrir después de terminarse el proceso | [PENDIENTE] |
| Otros puntos aplicables de la guía | [PENDIENTE] |

**Puntos de la guía no aplicables y motivo:** [PENDIENTE]

## Restricciones del pedido

<!-- Condiciones ya impuestas: compatibilidad, límites de alcance, requisitos
de accesibilidad o rendimiento medibles, o una tecnología expresamente exigida.
Ejemplo: operar WhatsApp desde su interfaz es una restricción; cómo se encuentra
el botón va en PLAN.md.
No conviertas una preferencia del agente en una restricción. -->

- [PENDIENTE]

## Criterios de aceptación

<!-- Resultados observables que permitan decidir si se cumple cada requisito.
Parte del Listo cuando del paso en la guía e incluye los casos alternativos
acordados. Cuando intervenga un modelo, indica cuántos intentos de cuántos deben
salir bien. No uses Funciona correctamente.
Repite el formato según sea necesario. -->

- **CA-01 · RF-01:** Dado [contexto], cuando [acción], entonces [resultado observable].
- **CA-02 · RF-02:** Dado [contexto], cuando [acción], entonces [resultado observable].

## Cómo se comprueba el comportamiento

<!-- Una fila por criterio: escenario y resultado que debemos comprobar.
La selección de tests, herramientas, comandos y evidencias se desarrolla en PLAN.md.
No marques los criterios como superados durante la especificación. -->

| Criterio | Condiciones y pasos | Resultado esperado |
| --- | --- | --- |
| CA-01 | [PENDIENTE] | [PENDIENTE] |
| CA-02 | [PENDIENTE] | [PENDIENTE] |

## Decisiones pendientes

<!-- Al resolverlas, actualiza las secciones afectadas. Escribe Ninguna cuando
no queden pendientes funcionales ni restricciones por decidir. -->

- [PENDIENTE]

<!-- ANTES DE SOLICITAR APROBACIÓN
Comprueba que el alcance está acordado, los flujos son coherentes, los puntos
mobile relevantes están cubiertos y cada requisito tiene criterios comprobables.
Resuelve las dudas y los marcadores pendientes. Mantén el diseño técnico en PLAN.md.
-->
