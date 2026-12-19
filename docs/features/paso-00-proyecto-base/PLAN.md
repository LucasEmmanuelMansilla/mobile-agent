# PLAN: Proyecto base

**SPEC de referencia:** [SPEC.md](SPEC.md)  
**Versión de la spec revisada:** aprobada el 18 de diciembre de 2026  
**Estado:** Aprobado <!-- Borrador | En revisión | Aprobado -->

<!-- PARA LA PERSONA
Copia esta plantilla como PLAN.md junto a la SPEC.md aprobada.
Este documento define la solución técnica. Una vez revisado, el agente puede
derivar TASKS.md con tareas, dependencias y comprobaciones.
-->

<!-- PARA EL AGENTE
- Lee la SPEC.md aprobada, las instrucciones del proyecto, 02-arquitectura.md,
  04-seguridad.md y MOBILE_GUIDELINES.md.
  Si falta un documento necesario o la spec no está aprobada, indícalo antes de avanzar.
- Inspecciona el repositorio. Referencia rutas verificadas y distingue las nuevas propuestas.
- Propón una solución proporcional al alcance y coherente con el proyecto.
  Reutiliza lo existente y justifica nuevas dependencias o cambios de arquitectura.
- Distingue hechos, decisiones confirmadas y propuestas. Consulta las decisiones
  no resueltas; haz pocas preguntas por vez y actualiza el plan con las respuestas.
- Referencia los requisitos y criterios por su ID, sin copiar toda la spec.
- Si una decisión cambia el comportamiento o alcance, vuelve a la spec y solicita
  confirmación. No resuelvas una duda de producto mediante una suposición técnica.
- Conserva estos comentarios. No implementes durante la planificación.
- Solicita aprobación antes de marcar el plan como Aprobado. La autorización
  para implementar debe ser explícita; no se deduce del estado de los documentos.
-->

## Contexto técnico verificado

<!-- Qué existe hoy y cómo participa en la funcionalidad. -->

| Componente o archivo existente | Ruta verificada | Responsabilidad y uso previsto |
| --- | --- | --- |
| Reglas del proyecto | `AGENTS.md`, `docs/GENERIC_RULES.md` | Convenciones de capas, Hilt, Navigation3, Compose y pruebas |
| Arquitectura | `docs/02-arquitectura.md` | Paquetes y librerías |
| Exclusiones de git | `.gitignore` | Ya cubre Gradle, builds, APK y claves. No hace falta cambiarlo |

No existe código: todas las rutas de `app/` y los archivos de Gradle que aparecen abajo son propuestas.

**Entorno comprobado:** JDK 17.0.20 en `JAVA_HOME`; `ANDROID_HOME` configurado; plataformas 35, 37.0 y 37.2; build-tools 34 a 37. El teléfono usa el motor de voz de Google (`com.google.android.tts`). Qué voces en español tiene descargadas no se comprobó.

**Convenciones y patrón de referencia:** las de `AGENTS.md`. Esta pantalla pasa a ser la referencia para las siguientes.

## Solución propuesta

<!-- Explica el enfoque y sus motivos. Describe las responsabilidades y el
recorrido de datos y eventos hasta la interfaz. Usa un diagrama si aporta claridad. -->

Una sola actividad de Compose con una única pantalla, `Home`, servida por Navigation3.

```text
toque ─► HomeScreen ─► HomeViewModel ─► NoticeSpeaker (interfaz) ─► SystemNoticeSpeaker ─► voz del sistema
              ▲               │
              └── HomeUiState ┘
```

1. `HomeViewModel` publica un `StateFlow<HomeUiState>`, con el estado del asistente y el aviso visible, si hay.
2. Al tocar el botón, muestra el aviso y le pide a `NoticeSpeaker` que lo diga. El aviso escrito no depende de que la voz funcione.
3. `SystemNoticeSpeaker` prepara la voz del sistema, elige una en español y habla reemplazando lo anterior.
4. Cuando la pantalla deja de estar visible, la voz se detiene.

`NoticeSpeaker` queda en la lógica central (`agent`) y su implementación en `voice`. Así el ViewModel se prueba con una voz falsa, y el paso 6 puede reutilizar la pieza para avisar que no hay conexión. Recibe un aviso con nombre (`ConversationUnavailable`), no un texto: el adaptador toma la frase de los recursos, la misma que se ve en pantalla.

## Paquetes y componentes afectados

<!-- La app tiene un solo módulo, app, dividido en los paquetes de 02-arquitectura.md.
Respeta la dirección de dependencias de AGENTS.md. Un módulo o paquete nuevo, o un
cambio de contrato, se justifica aquí y se refleja en 02-arquitectura.md. -->

| Paquete | Existe / nuevo | Responsabilidad y cambios | Dependencias afectadas |
| --- | --- | --- | --- |
| `agent` | Propuesto | Estado del asistente, avisos y la interfaz `NoticeSpeaker` | Ninguna |
| `voice` | Propuesto | Voz del sistema | Usa `agent` y Android |
| `ui` | Propuesto | Pantalla principal y tema | Usa `agent` y Compose |
| `core` | Propuesto | Hilt y navegación | Usa todos |

Las rutas de Kotlin parten de `app/src/main/java/dev/baqueano/app/`.

<!-- Distingue lo que se reutiliza, modifica o crea. Las rutas nuevas son propuestas.
Señala impacto sobre modelos, contratos o componentes compartidos. -->

| Componente o ruta | Acción | Cambio y responsabilidad | Requisito relacionado |
| --- | --- | --- | --- |
| `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, `gradle/libs.versions.toml`, `gradlew`, `gradlew.bat`, `gradle/wrapper/` | Crear | Compilación, con las versiones en un catálogo | RF-06 |
| `.gitattributes` | Crear | `gradlew` siempre con fin de línea LF, para que funcione fuera de Windows | RF-06 |
| `app/build.gradle.kts` | Crear | Módulo, SDK, dependencias y lint | RF-01, RF-06 |
| `app/src/main/AndroidManifest.xml` | Crear | Nombre, ícono, actividad vertical, acceso a la voz del sistema. Sin permisos y sin copia de seguridad | RF-01, RF-04 |
| `app/src/main/res/values/strings.xml` | Crear | Textos en español como idioma por defecto, así no dependen del idioma del sistema | RF-02, RF-04 |
| `app/src/main/res/` (ícono y tema de arranque) | Crear | Ícono vectorial adaptable y fondo oscuro desde el primer instante | RF-05 |
| `BaqueanoApplication.kt`, `MainActivity.kt` | Crear | Entrada de Hilt y de Compose | RF-01 |
| `core/navigation/Routes.kt`, `AppNavigation.kt` | Crear | Ruta `Home` | RF-01 |
| `core/di/VoiceModule.kt` | Crear | Une `NoticeSpeaker` con su implementación | RF-04 |
| `agent/AssistantStatus.kt`, `agent/NoticeSpeaker.kt` | Crear | Estado `Unavailable`, avisos e interfaz | RF-02, RF-04 |
| `voice/SystemNoticeSpeaker.kt`, `voice/SpanishVoiceSelector.kt` | Crear | Voz del sistema y elección de la voz | RF-04 |
| `ui/home/HomeViewModel.kt`, `HomeUiState.kt`, `HomeScreen.kt` | Crear | Estado, entrada con estado y `HomeContent` sin estado | RF-02, RF-03, RF-04 |
| `ui/theme/Color.kt`, `Theme.kt`, `Type.kt` | Crear | Tema oscuro único | RF-05 |
| `app/src/test/` | Crear | Pruebas de la tabla de validación | RF-06 |
| `AGENTS.md`, `README.md`, `docs/02-arquitectura.md` | Modificar | Comandos ya existentes, estado del proyecto y las piezas nuevas de `agent` y `voice` | RF-06 |

## Datos y contratos

<!-- Completa solo lo aplicable. Si un punto no aplica, indica el motivo. -->

- **Modelos y contratos de entrada y salida:** `NoticeSpeaker` tiene dos operaciones, decir un aviso y callar. No devuelve errores a la pantalla: si no puede hablar, lo registra sin datos personales y el aviso escrito queda igual.
- **Identificadores, relaciones y restricciones:** No aplica: no hay datos con identidad.
- **Origen de los datos mostrados y transformaciones:** textos fijos de los recursos de la app.
- **Herramientas del agente o de la voz, nuevas o modificadas:** No aplica: llegan en los pasos 5 y 6.
- **Rutas del backend:** No aplica: llega en el paso 4.
- **Qué se guarda en el teléfono, y por qué:** nada.
- **Qué datos salen del teléfono, hacia quién y qué se tapa antes:** ninguno. La app no declara el permiso de internet. La frase se entrega al motor de voz del sistema y es siempre la misma.

## Seguridad y control

<!-- Cómo se cumplen 04-seguridad.md y las invariantes de AGENTS.md.
Si la función no ejecuta acciones ni lee pantallas, escribe No aplica y el motivo. -->

No aplica: la app no ejecuta acciones ni lee pantallas. Sí se respeta que el estado no prometa algo que la app no hace.

## Estado, operaciones y errores

<!-- Cómo se implementan los comportamientos aprobados en la spec.
Referencia RF/CA y aplica las consideraciones relevantes de MOBILE_GUIDELINES.md. -->

- **Gestión del estado de interfaz y navegación:** `HomeUiState` es una clase de datos con el estado y el aviso opcional. El aviso aparece debajo del botón y queda visible. El contenido se ancla arriba para que el botón no se mueva bajo el dedo, y el aviso se trae a la vista en pantallas chicas. Volver desde `Home` sale de la app.
- **Conservación y restauración del estado:** el ViewModel lo mantiene al recrear la pantalla. Si Android termina el proceso, la app abre sin aviso.
- **Estado de la charla y de la tarea, y su concurrencia:** No aplica: todavía no existen.
- **Límites de pasos, tiempo, reintentos y costo:** No aplica.
- **Errores, reintentos y prevención de duplicados:**
  - Cada aviso reemplaza al anterior en la cola de voz (CA-04).
  - Si se toca antes de que la voz esté lista, se dice solo el último aviso al terminar de prepararse, y ninguno si la pantalla ya no está visible.
  - Orden de elección de la voz: español de Argentina, otro español de América, cualquier español. Se prefieren las voces instaladas que no usan la red. Sin voz en español no habla: no lee la frase con una voz en inglés (CA-07).
- **Otras consideraciones mobile aplicables y su solución:**
  - Contenido desplazable, sin alturas fijas para los textos (CA-05).
  - Botón de 200 dp como tamaño mínimo propuesto, por encima de los 120 dp exigidos (CA-03).
  - Solo el color no informa nada: el estado siempre tiene texto (CA-02).

## Dependencias y configuración

<!-- Librerías, servicios, permisos o configuración afectados. Verifica compatibilidad
con el proyecto y justifica las incorporaciones. No agregues dependencias por defecto. -->

Versiones estables publicadas, consultadas en los repositorios de Google, Maven Central y Gradle el 18 de diciembre de 2026:

| Pieza | Versión | Motivo |
| --- | --- | --- |
| Gradle | 9.6.0 | Mínima y predeterminada del plugin de Android 9.5 |
| Plugin de Android | 9.5.3 | Última estable. Admite hasta API 37 e incluye Kotlin |
| Kotlin, con los plugins de Compose y serialización | 2.4.21 | No se usa 2.5.0: Hilt 2.61 trae un lector de metadatos de Kotlin 2.3.21, que podría no entenderla |
| KSP | 2.3.16 | Genera el código de Hilt |
| Hilt | 2.61 | Inyección de dependencias |
| `hilt-lifecycle-viewmodel-compose` | 1.4.0 | Da `hiltViewModel()` sin sumar la navegación anterior |
| Compose BOM | 2026.12.00 | Compose 1.13.1, Material 3 1.5.0 y sus pruebas (`ui-test-junit4`) |
| Navigation3 | 1.2.2 | Navegación |
| `lifecycle-runtime-compose`, `lifecycle-viewmodel-navigation3` | 2.11.1 | Estado según el ciclo de vida, y un ViewModel por pantalla |
| `activity-compose` | 1.13.1 | Actividad con Compose |
| `kotlinx-serialization-core` | 1.13.0 | Claves de navegación |
| JUnit | 4.13.2 | Pruebas |
| `kotlinx-coroutines-test` | 1.11.0 | Pruebas del ViewModel |
| Robolectric | 4.18.1 | Probar la pantalla en la computadora, sin teléfono |

- **SDK:** `minSdk` 31, `compileSdk` 37.2 y `targetSdk` 37. Compose 1.13.1 exige compilar con 37.1 o superior.
- **Java:** 17, el instalado.
- **Robolectric** simula Android 12 (API 31), la misma versión del teléfono.
- **Lint:** los errores frenan la revisión. El aviso por fijar la orientación se desactiva solo en esa línea, con su motivo, porque es una decisión aprobada.
- **Sin permisos** ni servicios. Se declara la consulta `TTS_SERVICE`, que Android exige para encontrar el motor de voz.
- **No se agregan todavía** Retrofit, OkHttp ni el plugin para pruebas en el teléfono: ningún requisito de este paso los usa.

## Estrategia de validación

<!-- Una fila por criterio de la spec. Selecciona el método capaz de demostrarlo:
test unitario, integración, UI o prueba manual. No todos requieren todos los métodos.
Con modelos de IA, repite la prueba e informa cuántas veces salió bien.
Identifica tests existentes y separa los nuevos propuestos. Incluye regresiones relevantes.
Una captura aislada no demuestra persistencia ni ausencia de peticiones de red. -->

| Criterio | Método y test existente o propuesto | Entorno y datos necesarios | Evidencia prevista |
| --- | --- | --- | --- |
| CA-01 | Manual | moto g200 | Resultado anotado y captura del menú y de la pantalla |
| CA-02 | Prueba de `HomeContent` | Robolectric | Informe de pruebas |
| CA-03 | Prueba de `HomeContent`: etiqueta, acción y tamaño | Robolectric | Informe de pruebas |
| CA-04 | Pruebas de `HomeViewModel` con voz falsa y de `SystemNoticeSpeaker`, más escucha manual | JVM, Robolectric y moto g200 | Informe y resultado de lo escuchado |
| CA-05 | Prueba de `HomeContent` con texto a 2×, más manual | Robolectric y moto g200 | Informe y captura. La persona cambia y restaura el ajuste |
| CA-06 | Manual | moto g200 | Resultado de cada recorrido |
| CA-07 | Pruebas de `SpanishVoiceSelector` sin voces en español y del ViewModel con una voz que falla | JVM | Informe de pruebas |
| CA-08 | Prueba que calcula el contraste de cada par de colores usado, más manual en claro y oscuro | JVM y moto g200 | Informe y captura |
| CA-09 | Clonar el repositorio en una carpeta temporal y ejecutar el comando de pruebas | Computadora | Salida del comando y cantidad de pruebas |
| CA-10 | Ejecutar lint | Computadora | Salida del comando e informe |

**Comprobaciones de regresión:** no hay funciones previas.

**Comandos verificados para compilar y ejecutar tests:** todavía no se pueden ejecutar, porque no existe el proyecto. Se comprueban en la primera etapa:

```powershell
.\gradlew.bat :app:assembleDebug
.\gradlew.bat :app:testDebugUnitTest
.\gradlew.bat :app:lintDebug
```

**Pruebas en el teléfono real:** CA-01, CA-04, CA-05, CA-06 y CA-08. La persona compila, instala y abre la versión de depuración. No hacen falta cuentas ni datos.

**Limitaciones del entorno:** Robolectric no demuestra cómo suena la voz ni cómo se ve la app en el teléfono. Esos criterios quedan pendientes en `TASKS.md` hasta la prueba manual.

<!-- Esta sección planifica la validación. Durante la implementación, registra
en TASKS.md o en el informe de validación acordado los resultados y evidencias
reales. Distingue pruebas ejecutadas, fallidas, no ejecutadas y bloqueadas.
Compilar o tener tests en verde no sustituye revisar los criterios de la spec. -->

## Orden de implementación

<!-- Etapas y dependencias principales. El desglose ejecutable se escribe en TASKS.md.
Incluye puntos de comprobación para avanzar con cambios pequeños. -->

1. **Proyecto que compila.** Gradle, catálogo, Hilt, Navigation3 y una pantalla mínima. Comprobación: los tres comandos terminan bien.
2. **Pantalla principal.** Tema, ícono, estado y botón, con pruebas primero. Depende de 1. Comprobación: CA-02, CA-03, CA-05 y CA-08 en la computadora.
3. **Aviso escrito y hablado.** Depende de 2. Comprobación: CA-04 y CA-07 en la computadora.
4. **Cierre.** Documentos al día, copia limpia y prueba en el teléfono. Depende de 3. Comprobación: los diez criterios.

**Subagentes:** no hacen falta. Las etapas son cortas y cada una depende de la anterior.

## Riesgos y decisiones pendientes

<!-- Riesgos concretos de esta solución y cómo se resolverán, sin listas genéricas.
Escribe Ninguna en las decisiones pendientes cuando estén resueltas. -->

- **Riesgos y medidas acordadas:**
  - *Las versiones no funcionan juntas.* Cada una existe, pero la combinación no se probó. La etapa 1 lo resuelve antes de construir encima. Si hay que cambiar alguna, se actualiza este plan. *Resuelto en T-01:* funcionan sin cambiar ninguna.
  - *Windows bloquea `aapt2.exe`* (aparecido en T-01). El Control inteligente de aplicaciones rechaza la copia sin firma que descarga Gradle. Se usa la copia firmada por Google que trae el SDK, sin desactivar la protección. El plugin marca esa opción como experimental.
  - *El teléfono no tiene una voz en español instalada.* El aviso se ve igual. Para escucharlo, la persona la descarga desde los ajustes de voz.
  - *Android Studio no admite el plugin 9.5.3.* No se comprobó. Los comandos no dependen del editor; si al abrir el proyecto lo rechaza, se actualiza el editor o se baja la versión del plugin.
- **Decisiones pendientes:** Ninguna.

<!-- ANTES DE SOLICITAR APROBACIÓN
Comprueba que el plan cubre los requisitos, respeta las exclusiones, reutiliza
componentes verificados y permite demostrar todos los criterios de aceptación.
Resuelve dudas y marcadores pendientes. Si la spec cambió, revisa su impacto.
Tras aprobar el plan, deriva TASKS.md con IDs, dependencias, referencias a RF/CA
y comprobaciones. No marques una tarea terminada sin realizar su validación;
si está bloqueada, registra el motivo.
-->
