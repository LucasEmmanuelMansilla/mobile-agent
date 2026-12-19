package dev.baqueano.app.voice

import android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED
import android.speech.tts.Voice
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class SpanishVoiceSelectorTest {

    private val selector = SpanishVoiceSelector()

    @Test
    fun `prefers Argentina, then the rest of America, then any Spanish`() {
        val argentina = voice("es-AR")
        val unitedStates = voice("es-US")
        val spain = voice("es-ES")

        assertEquals(argentina, selector.select(setOf(spain, unitedStates, argentina)))
        assertEquals(unitedStates, selector.select(setOf(spain, unitedStates)))
        assertEquals(spain, selector.select(setOf(voice("en-US"), spain)))
    }

    @Test
    fun `prefers a voice that works without network`() {
        val offline = voice("es-ES")

        assertEquals(offline, selector.select(setOf(voice("es-AR", network = true), offline)))
    }

    @Test
    fun `prefers the best quality within the same region`() {
        val better = voice("es-US", quality = Voice.QUALITY_VERY_HIGH, name = "z")

        assertEquals(better, selector.select(setOf(voice("es-US", name = "a"), better)))
    }

    @Test
    fun `ignores voices that are not installed`() {
        assertNull(selector.select(setOf(voice("es-AR", features = setOf(KEY_FEATURE_NOT_INSTALLED)))))
    }

    @Test
    fun `finds nothing without a Spanish voice`() {
        assertNull(selector.select(setOf(voice("en-US"), voice("pt-BR"))))
        assertNull(selector.select(emptySet()))
    }

    private fun voice(
        tag: String,
        name: String = tag,
        quality: Int = Voice.QUALITY_NORMAL,
        network: Boolean = false,
        features: Set<String> = emptySet(),
    ) = Voice(name, Locale.forLanguageTag(tag), quality, Voice.LATENCY_NORMAL, network, features)
}
