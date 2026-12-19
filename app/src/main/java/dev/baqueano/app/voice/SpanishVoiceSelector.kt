package dev.baqueano.app.voice

import android.speech.tts.TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED
import android.speech.tts.Voice
import java.util.Locale
import javax.inject.Inject

/** Picks the installed Spanish voice closest to Argentina's, or none if there is no Spanish one. */
class SpanishVoiceSelector @Inject constructor() {

    fun select(voices: Set<Voice>): Voice? = voices
        .filter { it.locale.isSpanish() && KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty() }
        .minWithOrNull(
            compareBy<Voice> { it.isNetworkConnectionRequired }
                .thenBy { it.locale.distanceFromArgentina() }
                .thenByDescending { it.quality }
                .thenBy { it.name },
        )

    // Some engines report three-letter codes.
    private fun Locale.isSpanish() = language == "es" || language == "spa"

    private fun Locale.distanceFromArgentina() = when (country) {
        "AR", "ARG" -> 0
        "ES", "ESP", "" -> 2
        else -> 1
    }
}
