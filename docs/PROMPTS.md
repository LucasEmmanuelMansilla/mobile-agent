# Prompts

Cada paso de la [guía](03-guia-de-avance.md) empieza con una especificación. Copiá este prompt y
reemplazá lo que está entre corchetes.

## Escribir la especificación de un paso

Quiero que me ayudes a escribir la especificación del paso [número y nombre] de `docs/03-guia-de-avance.md`.

Primero, revisa el proyecto para entender qué existe y qué convenciones sigue: `AGENTS.md`, los documentos 01 a 06 de `docs/` y el código, si ya hay. También revisa el fichero `MOBILE_GUIDELINES.md` e incorpora al proceso SDD las revisiones que sean pertinentes. Comprueba que el paso anterior cumpla su «Listo cuando».

Después, prepara un borrador en `docs/features/[paso]/SPEC.md`, a partir de `docs/SPEC_TEMPLATE.md`, con la información que podamos comprobar, para completarlo y corregirlo juntos.

La especificación debe definir:

- Objetivo y comportamiento esperado.
- Qué está incluido y qué queda fuera del alcance.
- Flujos, reglas de negocio y casos de error.
- Criterios de aceptación concretos y cómo validar cada uno, a partir del «Listo cuando» del paso.
- Restricciones técnicas y decisiones pendientes.

No asumas decisiones que no estén definidas: pregúntame antes de incorporarlas. Puedes proponer opciones y recomendar una, pero espera mi confirmación antes de reflejarla como decisión tomada. Lo que ya figura en `docs/06-decisiones.md` está decidido; si algo lo contradice, avísame.

Investiga todo lo que puedas comprobar en el código y en la documentación oficial. Todo lo que no esté resuelto o no pueda deducirse con certeza debe quedar marcado como pendiente.

Hazme pocas preguntas por vez y actualiza la especificación con mis respuestas. Presta especial atención a:

- Que funcione para quien no ve la pantalla y para quien no puede tocarla.
- Qué pasa si la persona interrumpe, corrige o cancela.
- Qué acciones se confirman y cómo se comprueba su resultado.
- Qué datos salen del teléfono.
- El funcionamiento sin conexión o con el backend apagado.
- [Puntos propios de este paso]

No implementes nada hasta que revisemos y aprobemos explícitamente la especificación.
