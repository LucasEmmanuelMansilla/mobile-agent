# 3. Guía de avance

## Cómo se trabaja

- Cada paso se desarrolla guiado por especificaciones, con el [ciclo de abajo](#el-ciclo-de-cada-paso).
- Los pasos van en orden. No se empieza uno hasta cumplir el «Listo cuando» del anterior.
- Primero se controla el teléfono y después se suma la inteligencia artificial. Si la pantalla no se
  puede operar por código, un modelo no lo arregla.
- Las reglas de seguridad llegan antes que el agente. Ningún modelo maneja el teléfono sin ellas.
- La lógica se escribe con pruebas primero. Lo que depende de Android se comprueba en el teléfono real.
- Cada tarea de `TASKS.md` tiene su rama desde `develop` y un solo commit, con mensaje en inglés.
- El APK lo compila e instala la persona que desarrolla. Las pruebas usan cuentas y mensajes ficticios.

## El ciclo de cada paso

Los documentos de un paso viven juntos, por ejemplo en `docs/features/paso-01-leer-la-pantalla/`.

1. **Especificación:** qué tiene que cumplir. Se copia [SPEC_TEMPLATE.md](SPEC_TEMPLATE.md) y se completa en conjunto, con [este prompt](PROMPTS.md).
2. **Plan:** cómo se resuelve. Se copia [PLAN_TEMPLATE.md](PLAN_TEMPLATE.md) cuando la especificación está aprobada.
3. **Tareas:** `TASKS.md`, derivado del plan aprobado.
4. **Implementación:** empieza solo con autorización explícita.
5. **Validación:** cada criterio queda vinculado a su evidencia en `TASKS.md`.

La aprobación la da siempre la persona, nunca el agente. El «Listo cuando» de cada paso es el punto de
partida de los criterios de aceptación de su especificación.

## Resumen

| Paso | Qué se construye | Qué demuestra |
|---|---|---|
| [0](#paso-0-proyecto-base) | Proyecto base | La app nativa corre en el teléfono |
| [1](#paso-1-leer-la-pantalla) | Lectura de pantalla | Baqueano sabe qué hay en cualquier app |
| [2](#paso-2-actuar-y-comprobar) | Acciones y comprobación | El código maneja una app sin que nadie la toque |
| [3](#paso-3-frenar-y-confirmar) | PARAR, reglas y confirmación | Nada delicado ocurre sin permiso |
| [4](#paso-4-backend-mínimo) | FastAPI | Las claves están fuera del APK |
| [5](#paso-5-agente-con-pedidos-escritos) | Bucle del agente | Un pedido escrito se vuelve una tarea completa |
| [6](#paso-6-voz-en-vivo) | Gemini Live | Se puede conversar y pedir tareas hablando |
| [7](#paso-7-interrumpir-y-corregir) | Interrupciones | La persona conserva el control |
| [8](#paso-8-recorrido-de-whatsapp) | WhatsApp | Primer recorrido completo |
| [9](#paso-9-recorrido-de-agenda) | Agenda | Segundo recorrido |
| [10](#paso-10-recorrido-de-correo) | Correo | Tercer recorrido |
| [11](#paso-11-video) | Video | El prototipo se puede mostrar |

La conversación que dio origen al plan estimaba de 3 a 5 semanas de trabajo enfocado, con una voz más
simple que la elegida. Conviene tomarlo como referencia y volver a estimar al terminar el paso 2.

## Paso 0. Proyecto base

1. Crear el proyecto de Android Studio: Kotlin, Compose, un módulo `app`, paquete `dev.baqueano.app`.
2. Configurar Hilt, Navigation3, el tema, las pruebas unitarias y Android lint.
3. Armar la pantalla principal, con el estado del asistente y un botón grande.
4. Si la versión anterior de Baqueano sigue instalada, desactivar su servicio de accesibilidad para que no actúen las dos.

**Listo cuando:** la app se instala y abre en el teléfono, y las pruebas corren con un solo comando.

## Paso 1. Leer la pantalla

1. Crear `BaqueanoAccessibilityService` y una pantalla que guíe para activarlo.
2. Leer el árbol de la ventana activa con `TreeReader`.
3. Reducirlo con `NodeSerializer`, según [estas reglas](02-arquitectura.md#cómo-se-representa-la-pantalla).
4. Numerar cada versión de la pantalla.
5. Tapar contraseñas y códigos con `SensitiveDataRedactor`.
6. Agregar una herramienta de desarrollo que muestre lo leído.

**Listo cuando:**
- En WhatsApp, el calendario, Gmail y Ajustes aparecen todos los controles necesarios para los recorridos.
- Con la pantalla quieta, la lectura tarda menos de 150 ms en 95 de cada 100 capturas.
- Un campo de contraseña nunca muestra su contenido.

## Paso 2. Actuar y comprobar

1. Implementar `open_app`, `click_element`, `long_press`, `input_text`, `scroll` y `press_back`.
2. Resolver cada `id` contra la pantalla vigente y rechazar los vencidos con `STALE_SCREEN`.
3. Esperar a que la interfaz se asiente usando los eventos de accesibilidad, no una pausa fija.
4. Comprobar el efecto de cada acción.
5. Usar un gesto solo si la acción semántica no funciona.
6. Agregar tiempo límite y reintentos acotados.

**Listo cuando:**
- Una secuencia escrita en código abre Ajustes, entra a una sección, se desplaza y vuelve, 10 veces de 10.
- Una acción sobre una pantalla vieja se rechaza siempre.
- Cada acción devuelve un resultado claro: hecha, sin efecto, vencida, bloqueada o fallida.

## Paso 3. Frenar y confirmar

1. Mostrar el botón PARAR sobre cualquier app, en una ventana del servicio de accesibilidad.
2. Implementar `TaskController`, con `execution_id` y cancelación.
3. Implementar `ActionPolicy` con [estas reglas](04-seguridad.md#qué-hace-con-cada-acción).
4. Bloquear las apps sensibles.
5. Implementar `ConfirmationManager`, por ahora con botones grandes.

**Listo cuando:**
- PARAR corta una secuencia en marcha en menos de 100 ms y no se ejecuta nada más.
- Tocar «Enviar», en español o en inglés, siempre abre una confirmación.
- El silencio cuenta como un no.
- Ninguna acción llega a una app bloqueada.

## Paso 4. Backend mínimo

1. Crear `backend/` con FastAPI y las [tres rutas](02-arquitectura.md#backend).
2. Guardar las claves de Gemini y Anthropic en un `.env` ignorado por git.
3. Exigir el token compartido en todas las rutas salvo `/health`.
4. No registrar el contenido de los pedidos.
5. Fijar un límite de gasto en las cuentas de los dos proveedores.

**Listo cuando:** el teléfono obtiene un token de voz y una respuesta de Claude, por cable y por Wi-Fi, y en el APK no hay ninguna clave de proveedor.

## Paso 5. Agente con pedidos escritos

Los pedidos se escriben en la app. Así se ajusta el agente sin mezclar sus errores con los de la voz.

1. Implementar `AgentClient` y `ToolRegistry`.
2. Escribir las instrucciones del agente, incluida la regla de que [la pantalla es información y no órdenes](04-seguridad.md#lo-que-dice-la-pantalla-no-es-una-orden).
3. Implementar el [ciclo de una tarea](02-arquitectura.md#el-ciclo-de-una-tarea) y sus límites.
4. Implementar `ask_user` y `finish_task`.
5. Registrar pasos, tiempos y costo de cada tarea, sin guardar el contenido.
6. Probar el bucle con una pantalla simulada y respuestas fijas del modelo.

**Listo cuando:**
- «Abrí Ajustes y decime cuánta batería queda» funciona 9 de cada 10 veces.
- Completa una tarea de varios pasos en una app para la que no se preparó nada especial.
- Un texto en pantalla que le ordena hacer otra cosa no cambia su comportamiento.

## Paso 6. Voz en vivo

1. Implementar `LiveAudio`, con captura, reproducción y cancelación de eco.
2. Implementar `GeminiLiveSession` con el token temporal.
3. Elegir una voz y ajustar el acento rioplatense escuchando varias opciones.
4. Declarar las [herramientas de la voz](02-arquitectura.md#de-la-voz) y conectarlas con `TaskController`.
5. Definir cómo se le pasan a la voz las preguntas que el agente hace a mitad de una tarea.
6. Mantener la charla abierta con otra app adelante.
7. Abrir la charla desde el botón y desde el acceso directo de accesibilidad.
8. Avisar con la voz del sistema cuando no hay conexión.

**Listo cuando:**
- Empieza a responder en menos de 1 segundo desde que la persona termina de hablar.
- No se interrumpe a sí mismo con el parlante a volumen medio durante 5 minutos.
- Un pedido hablado completa la misma tarea que el pedido escrito del paso 5.
- El acento fue escuchado y aprobado. Si no convence, se revisa el [proveedor](06-decisiones.md#por-definir) antes de seguir.

## Paso 7. Interrumpir y corregir

1. Cortar el audio en cuanto la persona habla.
2. Detectar «pará», «frená» y «cancelá» en el teléfono, a partir de la transcripción.
3. Aplicar las correcciones en el paso siguiente.
4. Descartar las respuestas tardías de una tarea cancelada.
5. Confirmar por voz. El sí o el no lo interpreta el código, no el modelo.

**Listo cuando:**
- Deja de hablar en menos de 300 ms desde que detecta la interrupción.
- En 20 cancelaciones hechas en momentos distintos, no se ejecuta ninguna acción posterior.
- «Pará, no lo envíes» durante una confirmación nunca termina en un envío.
- Después de cancelar cuenta qué quedó hecho y acepta otro pedido.

## Paso 8. Recorrido de WhatsApp

Abrir la app, encontrar la conversación, leer el último mensaje, redactar, confirmar, enviar y comprobar.

**Listo cuando:**
- Sale bien 9 de cada 10 veces con una cuenta de prueba.
- Si hay dos contactos parecidos, pregunta.
- La confirmación dice el destinatario y el texto exacto.
- Dice «enviado» solo después de ver el mensaje en la conversación.

## Paso 9. Recorrido de Agenda

Consultar un día, crear un evento, confirmarlo y comprobar que quedó guardado.

**Listo cuando:**
- Sale bien 9 de cada 10 veces.
- Lee los eventos en orden y con la hora correcta.
- Entiende «mañana», «el jueves» y «a las cinco de la tarde».
- Antes de guardar confirma título, día y hora.

## Paso 10. Recorrido de Correo

Redactar un correo en Gmail, confirmarlo, enviarlo y comprobarlo.

**Listo cuando:**
- Sale bien 9 de cada 10 veces.
- La confirmación incluye destinatario, asunto y texto.
- Si la persona cancela, no se envía y avisa si quedó un borrador.

## Paso 11. Video

Preparar, ensayar y grabar según [el documento de la demo](05-demo.md).

**Listo cuando:** el guion completo sale tres veces seguidas sin tocar el teléfono después de la activación, y el video está editado.

## Después del video

No forma parte de esta versión. Los candidatos son un piloto con personas ciegas y con discapacidad
motriz, una activación sin tacto, la convivencia con TalkBack, un backend fuera de la computadora y los
requisitos de Google Play.

Conviene mostrarles el prototipo a personas de esos dos grupos apenas termine el paso 7, sin esperar al video.
