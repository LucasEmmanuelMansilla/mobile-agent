# 6. Decisiones

## Decidido

Fecha: 18 de diciembre de 2026.

| Tema | Decisión | Por qué |
|---|---|---|
| Plataforma | Solo Android, con Kotlin y Jetpack Compose | El centro del producto es `AccessibilityService`. Una capa híbrida suma distancia sin aportar |
| Meta | Prototipo real para un video | Demuestra la idea antes de invertir en un producto |
| Autonomía | El agente explora la interfaz de cualquier app permitida | No depende de una integración por app |
| Voz | Tiempo real desde el inicio, con Gemini Live 1 | La charla tiene que ser fluida e interrumpible |
| Decisiones sobre la pantalla | Claude Sonnet 5.5 | Dio buenos resultados en las pruebas anteriores del proyecto |
| Orquestador | En Kotlin | Las reglas y la cancelación quedan en el teléfono |
| Backend | FastAPI local, sin lógica | Solo protege las claves |
| Agenda y correo | Desde las apps, sin APIs de Google | Evita OAuth y muestra la autonomía |
| Envíos | Se confirman siempre | La persona puede no ver lo que se envía |
| Recorridos | WhatsApp, Agenda, Correo e interrupción | Cubren lo esencial del producto |
| Forma de trabajo | Desarrollo guiado por especificaciones, un ciclo por paso | Nada se programa sin un criterio aprobado |
| Base técnica | Hilt, Navigation3, Retrofit y kotlinx.serialization | Son las convenciones de [AGENTS.md](../AGENTS.md) |
| Versión mínima | Android 12 (API 31) | Es la única que se puede probar |
| Aspecto | Tema oscuro único, de alto contraste, y pantalla solo vertical | Un solo diseño que cuidar y filmar |
| Documentos | En español y en git | Quedan con historial |
| Nombre | Baqueano, `dev.baqueano.app` | Se mantiene la identidad |

## Cambios respecto de la conversación original

El plan nace de [esta conversación](https://chatgpt.com/share/6b25cb60-82f0-83ae-b9c6-62c37945a843). Se aparta de ella en estos puntos:

| La conversación proponía | Acá |
|---|---|
| `SpeechRecognizer` y `TextToSpeech` al principio | Voz en tiempo real desde el inicio. La del sistema queda para avisar que no hay conexión |
| OpenAI para decidir | Claude para decidir y Gemini para la voz |
| Orquestador en Python | Orquestador en Kotlin |
| Una sola máquina de estados | Dos, porque la charla y la tarea avanzan a la vez |
| Gmail API y Calendar API | Las apps de Gmail y calendario |
| Probar con TalkBack | Queda para después del prototipo |
| Historial en Room | Historial en memoria. No hace falta guardar nada para la demo |

## Medido en el teléfono

Pruebas hechas el 15 y el 18 de diciembre de 2026 en un moto g200 con Android 12, con la versión
anterior. El código se descartó, pero los resultados sobre el teléfono siguen valiendo.

**Lectura de pantalla**
- El árbol de accesibilidad alcanzó para entender WhatsApp, Calendar, Ajustes y Mercado Libre, sin imágenes. Gmail no se probó.
- Una pantalla reducida ocupa entre 120 y 1.250 tokens, aproximadamente.
- Con la pantalla ya cargada, la lectura suele tardar entre 6 y 22 ms. La primera vez llegó a unos 530 ms en WhatsApp.
- El sistema está en inglés y las apps en español.

**Botón PARAR**
- Se puede dibujar en Compose desde el servicio de accesibilidad, sin el permiso para mostrarse sobre otras apps.
- Respondió en 22 ms.
- Un botón que cambió de lugar hizo que un toque cayera en la app de abajo y modificara un ajuste real.

**Audio**
- Sin cancelación de eco, el micrófono escucha la voz del parlante más fuerte que a la persona.
- Con cancelación, el eco baja unos 80 dB y la voz de la persona se sigue escuchando encima.
- Con el servicio de accesibilidad activo, Android no silenció el micrófono en segundo plano.
- No se probaron auriculares, Bluetooth, volumen máximo ni ambientes ruidosos.

**Servicio de accesibilidad**
- Actualizar la app lo mantiene activo. «Forzar detención» lo desactiva y hay que volver a habilitarlo a mano.

## Costos

Precios publicados, consultados el 18 de diciembre de 2026.

| Servicio | Precio |
|---|---|
| Gemini Live 1, audio de entrada | USD 0,005 por minuto |
| Gemini Live 1, audio de salida | USD 0,018 por minuto |
| Claude Sonnet 5.5, entrada | USD 2 por millón de tokens |
| Claude Sonnet 5.5, salida | USD 10 por millón de tokens |

**Estimación, sin medir:** si cada paso usa unos 3.000 tokens de entrada y 200 de salida, cuesta menos
de un centavo, y una tarea de 10 pasos, unos 8 centavos. En la voz hay que sumar las transcripciones y
el contexto acumulado. El paso 5 de la guía empieza a medir el costo real.

Fuentes: [precios de Gemini](https://ai.google.dev/gemini-api/docs/pricing) y [Claude Sonnet 5.5](https://platform.claude.com/docs/en/models/sonnet-5-5/overview).

## Riesgos

| Riesgo | Qué se hace |
|---|---|
| El acento no suena rioplatense. Google documenta español en general, sin variante argentina | Se evalúa en el paso 6, antes de construir encima |
| Una app cambia su interfaz | Herramientas genéricas, sin recorridos grabados |
| La interfaz es más lenta que una API | Se mide desde el paso 5 |
| Gmail no expone bien algún control | Se comprueba en el paso 1 |
| El modelo se equivoca en una acción delicada | Reglas en código, confirmación y comprobación |
| La computadora o la red fallan en la demo | Se ensaya en el mismo lugar y Baqueano avisa si no hay conexión |

## Por definir

| Tema | Cuándo | Propuesta |
|---|---|---|
| Voz concreta de Gemini | Paso 6 | Elegirla escuchando varias |
| Proveedor de voz, si el acento no convence | Paso 6 | GPT-Live, que ofrece tres voces argentinas a USD 0,05 por minuto activo |
| Duración del silencio que cierra la charla | Paso 6 | 20 segundos |
| Activación sin tocar el teléfono | Después del video | Auricular, interruptor o palabra local |
