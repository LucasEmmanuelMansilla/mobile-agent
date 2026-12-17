package dev.baqueano.agentos.core

/** What the overlay shows; mirrors `OverlayView` in @baqueano/core. */
data class OverlayView(
  val phase: String,
  val thought: String?,
  val detail: String?,
  val step: Int,
  val maxSteps: Int,
  val targetIndex: Int?,
)

/** Where the bubble sits: always in the half of the screen opposite to the target (spike 03). */
enum class BubblePlacement {
  TOP,
  BOTTOM;

  companion object {
    fun choose(target: Bounds?, screen: ScreenSize): BubblePlacement {
      // Chats, search bars and send buttons live at the bottom: keep them in sight.
      if (target == null) return TOP
      val centerY = (target.top + target.bottom) / 2
      return if (centerY > screen.height / 2) TOP else BOTTOM
    }
  }
}

/**
 * Bubble copy in rioplatense Spanish. Text is cut to a fixed maximum so the bubble keeps a
 * constant size and the STOP button never moves under the user's finger (spike 03).
 */
object StatusText {
  const val MAX_LENGTH = 40

  fun of(view: OverlayView): String {
    val raw = when (view.phase) {
      "planning" -> "Planificando…"
      "observing" -> "Mirando la pantalla"
      "deciding" -> "Pensando…"
      "acting" -> view.thought?.takeIf { it.isNotBlank() } ?: "Actuando"
      "verifying" -> "Verificando"
      "replanning" -> "Replanificando…"
      "awaitingConfirmation" -> "Esperando tu confirmación"
      "askingUser" -> "Esperando tu respuesta"
      "paused" -> "En pausa"
      "done" -> view.detail?.let { "Listo: $it" } ?: "Listo"
      "failed" -> "Falló: ${view.detail ?: "error"}"
      "aborted" -> "Detenido"
      else -> view.phase
    }
    return if (raw.length > MAX_LENGTH) raw.take(MAX_LENGTH - 1) + "…" else raw
  }

  fun stepCounter(view: OverlayView): String = "%02d/%02d".format(view.step, view.maxSteps)
}
