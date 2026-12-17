package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RecognitionOutcomeTest {
  @Test
  fun `not hearing anything understandable is silence, which the agent may ask again`() {
    assertEquals(RecognitionOutcome.SILENCE, RecognitionOutcome.ofError(RecognitionOutcome.ERROR_SPEECH_TIMEOUT))
    assertEquals(RecognitionOutcome.SILENCE, RecognitionOutcome.ofError(RecognitionOutcome.ERROR_NO_MATCH))
  }

  @Test
  fun `a missing permission, microphone or service makes voice unavailable (buttons remain)`() {
    listOf(
      RecognitionOutcome.ERROR_INSUFFICIENT_PERMISSIONS,
      RecognitionOutcome.ERROR_AUDIO,
      RecognitionOutcome.ERROR_CLIENT,
      RecognitionOutcome.ERROR_NETWORK,
      RecognitionOutcome.ERROR_NETWORK_TIMEOUT,
      RecognitionOutcome.ERROR_SERVER,
      RecognitionOutcome.ERROR_RECOGNIZER_BUSY,
      99,
    ).forEach { assertEquals(RecognitionOutcome.UNAVAILABLE, RecognitionOutcome.ofError(it)) }
  }

  @Test
  fun `a missing language pack means trying another Spanish variant`() {
    // Seen on the moto g200: "Failed to get language pack of required locale: error 12".
    assertEquals(RecognitionOutcome.LANGUAGE, RecognitionOutcome.ofError(RecognitionOutcome.ERROR_LANGUAGE_NOT_SUPPORTED))
    assertEquals(RecognitionOutcome.LANGUAGE, RecognitionOutcome.ofError(RecognitionOutcome.ERROR_LANGUAGE_UNAVAILABLE))
  }

  @Test
  fun `tries Rioplatense first, then broader Spanish variants, then gives up`() {
    assertEquals(listOf("es-AR", "es-US", "es-419", "es"), RecognitionOutcome.LOCALES)
    assertEquals("es-US", RecognitionOutcome.nextLocale("es-AR"))
    assertEquals("es", RecognitionOutcome.nextLocale("es-419"))
    assertEquals(null, RecognitionOutcome.nextLocale("es"))
  }

  @Test
  fun `takes the first non-blank transcript, trimmed`() {
    assertEquals("sí dale", RecognitionOutcome.bestTranscript(listOf("  ", " sí dale ", "si")))
  }

  @Test
  fun `no transcripts means nothing was heard`() {
    assertNull(RecognitionOutcome.bestTranscript(null))
    assertNull(RecognitionOutcome.bestTranscript(listOf("", "  ")))
  }
}
