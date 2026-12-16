package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class VoiceChooserTest {
  private fun voice(
    name: String,
    tag: String,
    quality: Int = 400,
    network: Boolean = false,
    installed: Boolean = true,
  ) = VoiceOption(name, tag, quality, network, installed)

  @Test
  fun `prefers the best quality Spanish voice over the engine default`() {
    val chosen = VoiceChooser.choose(
      listOf(
        voice("es-us-x-esc-seanet-embedded", "es-US", quality = 300),
        voice("es-us-x-sfb-local", "es-US", quality = 400),
        voice("en-us-x-iol-local", "en-US", quality = 500),
      ),
    )
    assertEquals("es-us-x-sfb-local", chosen?.name)
  }

  @Test
  fun `with equal quality the closest accent wins - Argentina, then Latin America, then Spain`() {
    val voices = listOf(
      voice("es-es-x-eea-local", "es-ES"),
      voice("es-us-x-sfb-local", "es-US"),
      voice("es-ar-x-xxx-local", "es-AR"),
    )
    assertEquals("es-ar-x-xxx-local", VoiceChooser.choose(voices)?.name)
    assertEquals("es-us-x-sfb-local", VoiceChooser.choose(voices.filter { it.languageTag != "es-AR" })?.name)
  }

  @Test
  fun `prefers voices that work offline when quality and accent tie`() {
    val chosen = VoiceChooser.choose(
      listOf(
        voice("es-us-x-sfb-network", "es-US", network = true),
        voice("es-us-x-sfb-local", "es-US"),
      ),
    )
    assertEquals("es-us-x-sfb-local", chosen?.name)
  }

  @Test
  fun `never picks a voice that is not installed`() {
    val chosen = VoiceChooser.choose(
      listOf(
        voice("es-us-x-sfb-local", "es-US", quality = 500, installed = false),
        voice("es-us-x-esc-seanet-embedded", "es-US", quality = 300),
      ),
    )
    assertEquals("es-us-x-esc-seanet-embedded", chosen?.name)
  }

  @Test
  fun `returns null when there is no Spanish voice`() {
    assertNull(VoiceChooser.choose(listOf(voice("en-us-x-iol-local", "en-US"))))
  }

  @Test
  fun `is deterministic when everything ties`() {
    val chosen = VoiceChooser.choose(
      listOf(voice("es-us-x-sfb-local", "es-US"), voice("es-us-x-esd-local", "es-US")),
    )
    assertEquals("es-us-x-esd-local", chosen?.name)
  }
}
