# Mobile Guidelines

Al crear una especificación, tener en cuenta los siguientes puntos y aplicar los que correspondan a la funcionalidad. Si falta definir un comportamiento, consultarlo antes de asumirlo.

## Propios de Baqueano

- **Uso sin ver ni tocar:** comprobar que la función sirva a quien no ve la pantalla y a quien no puede tocarla. Todo aviso importante se dice en voz alta y todo control tiene una alternativa hablada.
- **Voz y audio:** definir qué dice, cuándo se calla y qué pasa si no entiende, si hay ruido o si entra una llamada. Contemplar eco, volumen, auriculares y Bluetooth.
- **Interrupción y cancelación:** definir qué ocurre si la persona habla, corrige o dice «pará» en cada momento. Indicar qué queda hecho, qué se descarta y cómo se informa.
- **Control de otras apps:** contemplar que la app no esté instalada, tarde en cargar, muestre un aviso inesperado, cambie de pantalla, pida iniciar sesión o no exponga un control. Considerar sistema en inglés y apps en español.
- **Acciones delicadas:** aplicar [las reglas de seguridad](04-seguridad.md). Definir qué se confirma, con qué palabras, y qué pasa si no hay respuesta.
- **Comprobación:** definir cómo se sabe que una acción funcionó y qué se dice cuando no se puede saber. No repetir un envío dudoso.
- **Modelos de IA:** contemplar respuestas lentas, inválidas, tardías o equivocadas, y contenido de pantalla que intente dar órdenes. Considerar límites de pasos, tiempo y costo.
- **Backend local:** contemplar que la computadora esté apagada o fuera de la red. Definir el aviso, que no puede depender de la conexión.

## Generales

- **Ciclo de vida:** contemplar qué ocurre al pasar a segundo plano, volver a la app, recrear una pantalla o terminarse el proceso. Definir qué sucede con las operaciones en curso.
- **Conservación del estado:** considerar qué debe mantenerse al navegar o reabrir la app, como la configuración. La charla y la tarea en curso no dependen de una pantalla. Distinguir estado temporal de datos persistentes: el historial vive solo en memoria.
- **Conectividad:** contemplar ausencia de conexión, red lenta, desconexiones durante una operación y recuperación. PARAR tiene que funcionar siempre sin red.
- **Persistencia y consistencia:** definir qué se guarda en el dispositivo y por qué. Esta versión no usa base de datos; si una función la necesita, es una decisión a confirmar.
- **Estados de interfaz:** contemplar carga, contenido, vacío, error y éxito. Dar feedback sobre las acciones y permitir recuperarse de los errores cuando corresponda.
- **Navegación e interrupciones:** considerar volver atrás, cancelar, salir con cambios sin guardar y regresar desde otra app. Contemplar enlaces externos o notificaciones si forman parte del flujo.
- **Interacción y formularios:** tener en cuenta teclado, foco, validaciones y visibilidad de las acciones. Evitar que pulsaciones repetidas produzcan envíos u operaciones duplicadas.
- **Pantallas y adaptación visual:** contemplar tamaños de pantalla, orientaciones admitidas, áreas del sistema y cambios en el tamaño del texto. Evitar contenido cortado o controles inaccesibles.
- **Accesibilidad de las pantallas propias:** considerar etiquetas, orden de foco, contraste y áreas táctiles grandes. No comunicar información únicamente mediante colores o gestos. La convivencia con TalkBack durante la charla está fuera de esta versión.
- **Permisos y capacidades del dispositivo:** contemplar micrófono rechazado, servicio de accesibilidad desactivado y permisos revocados durante el uso. Solicitar solo los accesos necesarios y definir alternativas cuando corresponda.
- **Rendimiento y recursos:** mantener la interfaz receptiva durante operaciones de red, audio y lectura de pantalla. Considerar latencia de cada paso, batería, uso de datos y pantallas con muchos elementos.
- **Trabajo en segundo plano:** Baqueano trabaja casi siempre con otra app adelante. Contemplar el servicio en primer plano, el micrófono, el bloqueo de pantalla y que Android termine el proceso. Definir cómo se informa una tarea cortada y cómo se evitan efectos duplicados.
- **Privacidad y seguridad:** considerar qué información se almacena, transmite o muestra, cómo se protege y cuándo se elimina. Evitar datos sensibles en logs y mensajes de error.
- **Idiomas y formatos:** la app habla español rioplatense. Contemplar fechas y horas dichas de forma natural («mañana», «a las cinco de la tarde»), números y nombres propios.
- **Validación en mobile:** incluir pruebas de los escenarios relevantes, como interrupciones, cancelaciones, cambios de conectividad y permisos. La lógica se prueba en la computadora; voz, accesibilidad y control de otras apps se comprueban en el teléfono real, con cuentas ficticias.

Estos puntos no amplían automáticamente el alcance. Incorporar al SPEC.md los requisitos, decisiones técnicas y criterios de aceptación que se deriven de los puntos aplicables y de las decisiones confirmadas.
