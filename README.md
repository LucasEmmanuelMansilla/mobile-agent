# Baqueano

Asistente de voz para manejar un teléfono Android sin tocarlo ni mirarlo. Está pensado para
personas ciegas o que no pueden usar las manos: le hablan como a otra persona y Baqueano abre las
apps, lee la pantalla, escribe, toca los botones y cuenta el resultado.

**Estado:** etapa de definición. Todavía no hay código. El próximo paso es el
[paso 0 de la guía](docs/03-guia-de-avance.md#paso-0-proyecto-base).

**Meta de esta versión:** un prototipo real, instalado por APK en un teléfono, con el que grabar un
video de 2 a 3 minutos.

## Tecnología

| Parte | Elección |
|---|---|
| App | Android nativo, Kotlin y Jetpack Compose |
| Control del teléfono | `AccessibilityService` |
| Voz | Gemini Live 1, en tiempo real |
| Decisiones sobre la pantalla | Claude Sonnet 5.5 |
| Backend | Python y FastAPI, local y mínimo: guarda las claves |

## Documentos

1. [Producto](docs/01-producto.md): qué hace la app, para quién y qué queda afuera.
2. [Arquitectura](docs/02-arquitectura.md): las piezas y cómo se comunican.
3. [Guía de avance](docs/03-guia-de-avance.md): qué se construye, en qué orden y cuándo está listo cada paso.
4. [Seguridad](docs/04-seguridad.md): qué puede hacer sola, qué confirma y qué tiene prohibido.
5. [Demo](docs/05-demo.md): guion y preparación del video.
6. [Decisiones](docs/06-decisiones.md): lo decidido, lo medido y lo que falta definir.

## Cómo se trabaja

Cada paso de la guía pasa por especificación, plan, tareas, implementación y validación.

- [AGENTS.md](AGENTS.md): convenciones del proyecto y reglas para agentes de IA. `CLAUDE.md` lo importa.
- [Reglas generales](docs/GENERIC_RULES.md) y [guía mobile](docs/MOBILE_GUIDELINES.md).
- Plantillas de [especificación](docs/SPEC_TEMPLATE.md) y de [plan](docs/PLAN_TEMPLATE.md).
- [Prompt](docs/PROMPTS.md) para empezar un paso.
