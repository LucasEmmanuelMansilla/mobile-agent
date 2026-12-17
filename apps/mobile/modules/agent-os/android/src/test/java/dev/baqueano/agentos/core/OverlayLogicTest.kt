package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class BubblePlacementTest {
  private val screen = ScreenSize(1080, 2460)

  @Test
  fun `defaults to the top, leaving free the bottom where apps keep the field to write in`() {
    assertEquals(BubblePlacement.TOP, BubblePlacement.choose(null, screen))
  }

  @Test
  fun `goes to the half opposite to the target so it never covers it`() {
    assertEquals(BubblePlacement.TOP, BubblePlacement.choose(Bounds(180, 2124, 342, 2191), screen))
    assertEquals(BubblePlacement.BOTTOM, BubblePlacement.choose(Bounds(0, 270, 1080, 400), screen))
  }

  @Test
  fun `uses the target center to decide`() {
    // Spans the middle but its center is in the upper half.
    assertEquals(BubblePlacement.BOTTOM, BubblePlacement.choose(Bounds(0, 800, 1080, 1300), screen))
  }
}

class StatusTextTest {
  private fun view(phase: String, thought: String? = null, detail: String? = null) =
    OverlayView(phase = phase, thought = thought, detail = detail, step = 3, maxSteps = 40, targetIndex = null)

  @Test
  fun `describes each phase in rioplatense Spanish`() {
    assertEquals("Planificando…", StatusText.of(view("planning")))
    assertEquals("Mirando la pantalla", StatusText.of(view("observing")))
    assertEquals("Esperando tu respuesta", StatusText.of(view("askingUser")))
    assertEquals("Pensando…", StatusText.of(view("deciding")))
    assertEquals("Verificando", StatusText.of(view("verifying")))
    assertEquals("Replanificando…", StatusText.of(view("replanning")))
    assertEquals("Esperando tu confirmación", StatusText.of(view("awaitingConfirmation")))
    assertEquals("En pausa", StatusText.of(view("paused")))
    assertEquals("Detenido", StatusText.of(view("aborted")))
  }

  @Test
  fun `shows the thought while acting and the outcome at the end`() {
    assertEquals("Toco Display", StatusText.of(view("acting", thought = "Toco Display")))
    assertEquals("Actuando", StatusText.of(view("acting")))
    assertEquals("Listo: Modo oscuro activado", StatusText.of(view("done", detail = "Modo oscuro activado")))
    assertEquals("Falló: NoEffect", StatusText.of(view("failed", detail = "NoEffect")))
  }

  @Test
  fun `cuts long text so the bubble never grows`() {
    val text = StatusText.of(view("acting", thought = "x".repeat(200)))
    assertTrue(text.length <= StatusText.MAX_LENGTH)
    assertTrue(text.endsWith("…"))
  }

  @Test
  fun `formats the step counter with fixed width`() {
    assertEquals("03/40", StatusText.stepCounter(view("acting")))
  }
}
