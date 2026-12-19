# 2. Arquitectura

## La idea central

Hay dos modelos con trabajos distintos, y el código de Android tiene la última palabra.

- **La voz (Gemini Live 1)** conversa: escucha, habla, acepta interrupciones y entiende qué quiere la persona.
- **El agente (Claude Sonnet 5.5)** opera: mira la pantalla y elige el próximo paso.
- **Android (Kotlin)** valida, ejecuta, comprueba y cancela. Ningún modelo toca el teléfono directamente.

Separarlos permite seguir conversando mientras una tarea avanza.

```text
 Persona
   │ voz
   ▼
┌────────────────────── Teléfono (Kotlin) ──────────────────────┐
│                                                                │
│  voice ──── pedido, corrección, «pará» ────► agent             │
│    ▲                                           │               │
│    └──── resultado, pregunta ──────────────────┤               │
│                                                ▼               │
│              safety ◄── acción pedida ──── execution           │
│                 └── permitir, confirmar, bloquear ──►│         │
│                                                ▼               │
│                                         accessibility ──► apps │
└───────┬───────────────────────────────┬────────────────────────┘
        │ audio (WebSocket directo)     │ token de voz y pedidos al agente
        ▼                               ▼
   Gemini Live 1              FastAPI local ──► Claude Sonnet 5.5
```

## Qué corre en cada lado

### Teléfono

Toda la lógica: la conversación, el bucle del agente, las herramientas, las reglas de seguridad y la
cancelación. Se escribe en Kotlin, con una interfaz en Jetpack Compose.

### Backend

FastAPI corre en la computadora de desarrollo. Existe para que las claves no estén dentro del APK. No
conoce tareas, pantallas ni reglas, y no guarda el contenido que reenvía.

| Ruta | Qué hace |
|---|---|
| `GET /health` | Dice si está disponible |
| `POST /live/token` | Pide a Google un token temporal para abrir una sesión de voz |
| `POST /agent/messages` | Reenvía el pedido a Claude y devuelve la respuesta |

- Cada pedido lleva un token compartido entre el teléfono y el backend. En el teléfono se guarda cifrado con Android Keystore.
- Con cable se llega por `adb reverse`. Sin cable, por Wi-Fi. Ahí el contenido de la pantalla viaja por
  la red local, así que se usa solo una red propia, o HTTPS.
- Si la computadora está apagada, Baqueano no funciona. Tiene que avisarlo con la voz del sistema.

## Paquetes de la app

Un solo módulo de Gradle, `app`, con el paquete `dev.baqueano.app`:

| Paquete | Responsabilidad | Piezas principales |
|---|---|---|
| `ui` | Pantalla principal, permisos y estado | Pantallas Compose |
| `overlay` | Estado y botón PARAR sobre otras apps | Ventana del servicio de accesibilidad |
| `voice` | Audio, sesión en vivo y voz del sistema | `VoiceSession` (interfaz), `GeminiLiveSession`, `LiveAudio`, `SystemNoticeSpeaker` |
| `agent` | Bucle del agente y contexto | `AgentOrchestrator`, `ToolRegistry`, `AgentClient` y `NoticeSpeaker` (interfaces), `AssistantStatus` |
| `backend` | Comunicación con FastAPI | Servicio de Retrofit, DTO y la implementación de `AgentClient` |
| `accessibility` | Leer la interfaz y accionar nodos | `BaqueanoAccessibilityService`, `TreeReader`, `NodeSerializer`, `NodeResolver` |
| `execution` | Ejecutar, cancelar y limitar | `ActionExecutor`, `TaskController` |
| `safety` | Reglas, confirmaciones y datos sensibles | `ActionPolicy`, `ConfirmationManager`, `SensitiveDataRedactor` |
| `verification` | Comprobar el efecto de cada acción | `ScreenObserver`, `ActionVerifier` |
| `core` | Inyección de dependencias y navegación | `core/di`, `core/navigation` |

- El servicio de accesibilidad solo observa y acciona. No contiene lógica del agente.
- `agent`, `execution`, `safety` y `verification` dependen de interfaces, no de clases de Android. Así
  se prueban en la computadora, sin teléfono.
- `NoticeSpeaker` dice avisos con la voz del sistema, sin red. Todo aviso se muestra también por escrito, porque la voz puede fallar.
- `VoiceSession` es una interfaz para poder cambiar de proveedor de voz sin tocar el resto.

### Librerías

| Uso | Elección |
|---|---|
| Inyección de dependencias | Hilt |
| Navegación entre pantallas propias | Navigation3 |
| Llamadas al backend | Retrofit y kotlinx.serialization |
| Sesión de voz | WebSocket de OkHttp |
| Concurrencia y estado | Corrutinas y `StateFlow` |

Las convenciones de código y la dirección de las dependencias están en [AGENTS.md](../AGENTS.md#architecture).

## Cómo se representa la pantalla

El árbol de accesibilidad completo tiene mucho ruido. `NodeSerializer` lo reduce a lo útil:

```json
{
  "screen_version": 42,
  "package": "com.whatsapp",
  "elements": [
    { "id": "n1", "role": "button", "label": "Volver" },
    { "id": "n2", "role": "text", "label": "Hola, ¿cómo estás?" },
    { "id": "n3", "role": "input", "hint": "Mensaje" },
    { "id": "n4", "role": "button", "label": "Enviar" }
  ]
}
```

- Los `id` valen solo para esa `screen_version`. Si la pantalla cambió, la acción se rechaza con
  `STALE_SCREEN` y el agente vuelve a mirar.
- Se descartan los nodos invisibles, las barras del sistema y las ventanas del propio Baqueano.
- Un contenedor que se puede tocar toma su etiqueta del texto que tiene adentro.
- `text` y `contentDescription` se combinan sin repetirse.
- Las contraseñas y los códigos de verificación se tapan antes de salir del teléfono.

## Herramientas

### Del agente

Son genéricas: no hay herramientas especiales para WhatsApp ni para Gmail.

| Herramienta | Qué hace |
|---|---|
| `get_screen_context` | Devuelve la pantalla actual |
| `open_app` | Abre una app por su nombre |
| `click_element` | Activa un elemento |
| `long_press` | Mantiene presionado un elemento |
| `input_text` | Escribe en un campo |
| `scroll` | Desplaza una lista |
| `press_back` | Vuelve atrás |
| `wait_for_ui_change` | Espera un cambio de pantalla |
| `ask_user` | Le hace una pregunta a la persona |
| `finish_task` | Termina e informa el resultado |

Una acción incluye lo que el agente cree que va a tocar, para detectar errores:

```json
{
  "tool": "click_element",
  "arguments": { "element_id": "n4", "expected_label": "Enviar", "screen_version": 42 }
}
```

El modelo no recibe ni envía coordenadas. Si un elemento no acepta la acción semántica,
`ActionExecutor` puede usar `dispatchGesture()` sobre el centro de ese mismo elemento.

### De la voz

| Herramienta | Qué hace |
|---|---|
| `start_task` | Le pasa un pedido al agente |
| `update_task` | Corrige la tarea en marcha |
| `cancel_task` | Cancela la tarea |
| `get_task_status` | Consulta en qué anda |

`start_task` se declara `NON_BLOCKING` para que la charla siga mientras la tarea avanza. Gemini Live no
avisa la cancelación de ese tipo de llamadas, así que el estado y la cancelación los lleva siempre
`TaskController`.

## El ciclo de una tarea

1. **Mirar:** se captura la pantalla actual.
2. **Decidir:** Claude recibe el pedido, la pantalla, lo ya hecho y las correcciones, y pide una herramienta.
3. **Validar:** se comprueba la versión, que el elemento exista y qué dice `ActionPolicy`.
4. **Confirmar:** solo si la regla lo exige.
5. **Ejecutar:** con tiempo límite.
6. **Comprobar:** se espera a que la interfaz se asiente y se verifica el efecto.
7. **Repetir** o terminar.

```text
IDLE → THINKING → EXECUTING → VERIFYING → THINKING … → COMPLETED
          │  ▲
          ▼  │
  AWAITING_CONFIRMATION

Desde cualquier estado activo: CANCELLED o FAILED
```

La conversación tiene su propio estado (`CLOSED`, `CONNECTING`, `OPEN`). No se mezcla con el de la
tarea porque Baqueano escucha y ejecuta al mismo tiempo.

**Límites iniciales por tarea**, a ajustar con mediciones: 25 pasos, 2 minutos sin contar la espera de
la persona y 2 reintentos por acción.

## Interrumpir y cancelar

| La persona | Qué pasa |
|---|---|
| Habla mientras Baqueano habla | Se corta el audio y se vacía lo que faltaba reproducir |
| Corrige el pedido | `update_task`: el agente lo toma en el paso siguiente |
| Dice «pará» o toca PARAR | La tarea se cancela en el teléfono, sin esperar a ningún modelo |

Cada tarea tiene un `execution_id`. Al cancelarla se aborta el pedido a Claude, se descartan las
acciones pendientes y se ignora toda respuesta que llegue tarde con ese identificador.

«Pará» se detecta en la transcripción que envía Gemini, así que tarda lo que tarde en llegar. El botón
PARAR es la vía inmediata y funciona sin red.

## Audio

- **Entrada:** PCM de 16 bits, 16 kHz, mono, con la fuente `VOICE_COMMUNICATION`, cancelación de eco y reducción de ruido.
- **Salida:** 24 kHz, con `USAGE_ASSISTANT`.
- **Conexión:** WebSocket directo con Google y un token temporal. El audio no pasa por el backend.
- **Idioma:** `language_code` en español más una indicación de estilo rioplatense. Si se omite, la voz tiende al inglés de Estados Unidos.
- **Duración:** una sesión de audio dura 15 minutos. Para pasarlos hay que activar la compresión de contexto.
- **Micrófono:** un servicio en primer plano lo mantiene abierto mientras dura la charla, con un indicador visible.

## Pedidos a Claude

- Modelo `claude-sonnet-5-5`, con esfuerzo `medium` como punto de partida. Se mide antes de cambiarlo.
- Este modelo no permite forzar el uso de una herramienta. Si responde solo con texto, el orquestador
  no lo toma como tarea terminada: le pide que use `finish_task` o `ask_user`.
- Las instrucciones y las herramientas van primero y no cambian durante la tarea, para aprovechar la caché.
- El historial solo crece. Editar mensajes anteriores puede invalidar los bloques de razonamiento.

## Permisos de Android

| Permiso o acceso | Para qué | Cuándo se pide |
|---|---|---|
| Micrófono | Escuchar | Al abrir la primera charla |
| Servicio de accesibilidad | Leer y operar la pantalla | En la configuración inicial, desde Ajustes |
| Notificaciones | Mostrar que la charla está abierta | Al abrir la primera charla (Android 13 o superior) |
| Servicio en primer plano con micrófono | Seguir escuchando con otra app adelante | Se declara, no se pide |
| Internet | Hablar con Gemini y el backend | Se declara, no se pide |

No hacen falta permisos de contactos, calendario ni SMS: todo se hace desde la interfaz de las apps.

## Referencias

- [Crear un servicio de accesibilidad](https://developer.android.com/guide/topics/ui/accessibility/service)
- [Gemini Live API](https://ai.google.dev/gemini-api/docs/live-api), [tokens temporales](https://ai.google.dev/gemini-api/docs/live-api/ephemeral-tokens), [herramientas](https://ai.google.dev/gemini-api/docs/live-api/tools) y [sesiones](https://ai.google.dev/gemini-api/docs/live-api/session-management)
- [Claude Sonnet 5.5](https://platform.claude.com/docs/en/models/sonnet-5-5/overview) y [sus cambios](https://platform.claude.com/docs/en/models/sonnet-5-5/whats-new-sonnet-5-5)
