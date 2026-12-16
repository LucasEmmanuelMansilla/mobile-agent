package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SpeechTextTest {
  @Test
  fun `keeps plain sentences as they are`() {
    assertEquals("Entro a Display", SpeechText.clean("Entro a Display"))
  }

  @Test
  fun `reads the breadcrumb arrow as a pause`() {
    assertEquals("Estoy en Ajustes, Pantalla", SpeechText.clean("Estoy en Ajustes › Pantalla"))
  }

  @Test
  fun `drops markdown the voice would spell out`() {
    assertEquals("Listo. Mandé el mensaje", SpeechText.clean("**Listo.** _Mandé_ el `mensaje` #"))
  }

  @Test
  fun `collapses whitespace and line breaks`() {
    assertEquals("No pude: no hay conexión", SpeechText.clean("  No pude:\n\n no   hay conexión  "))
  }

  @Test
  fun `says nothing for blank text`() {
    assertNull(SpeechText.clean("   \n "))
    assertNull(SpeechText.clean("** __ ``"))
  }

  @Test
  fun `cuts long text at a sentence end within the limit`() {
    val sentence = "Esta es una oración de prueba bastante larga. "
    val text = sentence.repeat(20)
    val cleaned = SpeechText.clean(text)!!
    assertTrue(cleaned.length <= SpeechText.MAX_LENGTH)
    assertTrue(cleaned.endsWith("larga."))
  }

  @Test
  fun `cuts at a word when there is no sentence end`() {
    val cleaned = SpeechText.clean("palabra ".repeat(100))!!
    assertTrue(cleaned.length <= SpeechText.MAX_LENGTH)
    assertTrue(cleaned.endsWith("palabra"))
  }
}
