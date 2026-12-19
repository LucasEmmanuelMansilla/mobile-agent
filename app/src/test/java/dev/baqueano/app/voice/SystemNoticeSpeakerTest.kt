package dev.baqueano.app.voice

import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.Voice
import dev.baqueano.app.agent.Notice
import java.util.Locale
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowTextToSpeech

@RunWith(RobolectricTestRunner::class)
class SystemNoticeSpeakerTest {

    private val speaker =
        SystemNoticeSpeaker(RuntimeEnvironment.getApplication(), SpanishVoiceSelector())

    @After
    fun tearDown() = ShadowTextToSpeech.reset()

    @Test
    fun `says the notice with a Spanish voice`() {
        installVoice("es-US")

        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)
        engineStarts()

        assertEquals(listOf(PHRASE), engine().spokenTextList)
        assertEquals("es-US", engine().currentVoice.locale.toLanguageTag())
    }

    @Test
    fun `touches before the voice is ready say a single notice`() {
        installVoice("es-US")

        repeat(5) { speaker.speak(Notice.CONVERSATION_UNAVAILABLE) }
        engineStarts()

        assertEquals(listOf(PHRASE), engine().spokenTextList)
    }

    @Test
    fun `each notice replaces the one being said`() {
        installVoice("es-US")
        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)
        engineStarts()

        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)

        assertEquals(TextToSpeech.QUEUE_FLUSH, engine().queueMode)
    }

    @Test
    fun `stopping silences the voice`() {
        installVoice("es-US")
        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)
        engineStarts()
        assertFalse(engine().isStopped)

        speaker.stop()

        assertTrue(engine().isStopped)
    }

    @Test
    fun `stopping before the voice is ready says nothing later`() {
        installVoice("es-US")
        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)

        speaker.stop()
        engineStarts()

        assertEquals(emptyList<String>(), engine().spokenTextList)
    }

    @Test
    fun `stays silent instead of reading Spanish with another voice`() {
        installVoice("en-US")

        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)
        engineStarts()

        assertEquals(emptyList<String>(), engine().spokenTextList)
    }

    @Test
    fun `tries again after the engine fails to start`() {
        installVoice("es-US")
        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)
        val failed = ShadowTextToSpeech.getLastTextToSpeechInstance()
        engineStarts(TextToSpeech.ERROR)
        assertTrue(shadowOf(failed).isShutdown)

        speaker.speak(Notice.CONVERSATION_UNAVAILABLE)
        engineStarts()

        assertNotSame(failed, ShadowTextToSpeech.getLastTextToSpeechInstance())
        assertEquals(listOf(PHRASE), engine().spokenTextList)
    }

    private fun installVoice(tag: String) = ShadowTextToSpeech.addVoice(
        Voice(tag, Locale.forLanguageTag(tag), Voice.QUALITY_NORMAL, Voice.LATENCY_NORMAL, false, emptySet()),
    )

    private fun engineStarts(status: Int = TextToSpeech.SUCCESS) {
        engine().onInitListener.onInit(status)
        shadowOf(Looper.getMainLooper()).idle()
    }

    private fun engine() = shadowOf(ShadowTextToSpeech.getLastTextToSpeechInstance())

    private companion object {
        const val PHRASE = "Todavía no puedo conversar"
    }
}
