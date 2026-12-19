# 1. Producto

## Qué es

Baqueano maneja el teléfono por la persona. Entiende un pedido hablado, opera las apps ya instaladas
a través de su interfaz, comprueba que cada acción haya funcionado y responde con voz.

No necesita una integración por cada app. Lee los botones, textos y campos que Android expone a los
servicios de accesibilidad y decide qué hacer con ellos.

## Para quién

- **Personas ciegas o con baja visión:** no deberían tener que aprender dónde está cada cosa en cada app.
- **Personas que no pueden usar las manos:** después de activar la charla, todo se hace hablando.

Son dos públicos con necesidades distintas. Una persona ciega puede tocar un botón grande; una
persona sin movilidad en las manos puede ver la pantalla, pero no tocarla. Ninguna función puede
depender solo de la vista ni solo del tacto.

## Cómo es usarlo

> **Persona:** Fijate qué me escribió Juan.
>
> **Baqueano:** Dice que ya salió y pregunta si llevás algo.
>
> **Persona:** Decile que llevo el postre.
>
> **Baqueano:** Le mando a Juan, por WhatsApp: «Llevo el postre». ¿Lo envío?
>
> **Persona:** Sí.
>
> **Baqueano:** Enviado.

Y si la persona cambia de idea:

> **Persona:** Mandale un mail a Martín confirmando la reunión.
>
> **Baqueano:** Dale.
>
> **Persona:** Pará, no. Mejor fijate qué tengo mañana.
>
> **Baqueano:** Listo, no mandé nada. Mañana tenés dos cosas: la primera es a las diez.

## Cómo se comporta

1. **No hay comandos que aprender.** Se le habla con naturalidad.
2. **Siempre se lo puede interrumpir**, mientras habla y mientras trabaja.
3. **Habla como una persona, no como un registro.** No relata cada toque. Avisa que empezó, trabaja en
   silencio y cuenta el resultado.
4. **No da por hecho lo que no comprobó.** Dice «enviado» solo si vio el mensaje en la conversación.
5. **Si no puede, lo dice** y explica qué quedó hecho y qué no.
6. **Pregunta cuando hay dudas.** Si hay dos Juanes, no elige por su cuenta.

## Qué hace esta versión

| Función | Alcance |
|---|---|
| Conversar | Charla en tiempo real, en español rioplatense, con interrupciones |
| Abrir y recorrer apps | Cualquier app que exponga su interfaz, salvo las [bloqueadas](04-seguridad.md#apps-bloqueadas) |
| Leer la pantalla | Contar qué hay o responder una pregunta puntual |
| WhatsApp | Buscar una conversación, leer el último mensaje, responder |
| Agenda | Consultar un día y crear un evento, desde la app de calendario |
| Correo | Redactar y enviar, desde la app de Gmail |
| Corregir y cancelar | Cambiar el pedido en marcha o frenar todo |

WhatsApp, Agenda y Correo son los recorridos que tienen que funcionar de punta a punta. En el resto
de las apps el agente puede explorar, pero el resultado no está garantizado.

## Qué queda afuera

- iPhone.
- Publicación en Google Play, cuentas de usuario y cobros.
- Escucha permanente o palabra de activación.
- Integraciones por API con Gmail, Google Calendar u otros servicios.
- Interpretar capturas de pantalla. Si una app no expone su interfaz, Baqueano avisa que no puede usarla.
- Convivencia con TalkBack. Baqueano es la voz del teléfono durante la charla.
- Bancos, billeteras y gestores de contraseñas.

## Cómo se activa

La charla se abre con el botón grande de la app o con el acceso directo de accesibilidad de Android.
Se cierra con «chau», con el botón o tras unos 20 segundos de silencio sin tareas en marcha.

**Límite conocido:** esa primera activación todavía exige un toque, así que el prototipo no resuelve
el arranque para quien no puede tocar el teléfono. Se podría resolver con un auricular, un
interruptor externo o una palabra de activación local. Hay que estudiarlo antes de un piloto con usuarios.
