package dev.baqueano.agentos.core

/**
 * What a speech recognition error means for a spoken question. SILENCE: nothing understandable
 * was said, the question may be asked again. UNAVAILABLE: voice cannot be used right now
 * (permission, microphone, service), so only the on-screen buttons remain.
 */
enum class RecognitionOutcome {
  SILENCE,
  /** The recognizer has no pack for this locale: try another Spanish variant. */
  LANGUAGE,
  UNAVAILABLE;

  companion object {
    // android.speech.SpeechRecognizer error codes, mirrored to keep this JVM-pure.
    const val ERROR_NETWORK_TIMEOUT = 1
    const val ERROR_NETWORK = 2
    const val ERROR_AUDIO = 3
    const val ERROR_SERVER = 4
    const val ERROR_CLIENT = 5
    const val ERROR_SPEECH_TIMEOUT = 6
    const val ERROR_NO_MATCH = 7
    const val ERROR_RECOGNIZER_BUSY = 8
    const val ERROR_INSUFFICIENT_PERMISSIONS = 9
    const val ERROR_LANGUAGE_NOT_SUPPORTED = 12
    const val ERROR_LANGUAGE_UNAVAILABLE = 13

    /** Rioplatense first, then broader variants the recognizer is more likely to have. */
    val LOCALES = listOf("es-AR", "es-US", "es-419", "es")

    fun nextLocale(locale: String): String? = LOCALES.getOrNull(LOCALES.indexOf(locale) + 1)

    fun ofError(code: Int): RecognitionOutcome = when (code) {
      ERROR_SPEECH_TIMEOUT, ERROR_NO_MATCH -> SILENCE
      ERROR_LANGUAGE_NOT_SUPPORTED, ERROR_LANGUAGE_UNAVAILABLE -> LANGUAGE
      else -> UNAVAILABLE
    }

    /** The recognizer's best guess comes first; blank guesses do not count. */
    fun bestTranscript(results: List<String>?): String? =
      results?.map { it.trim() }?.firstOrNull { it.isNotEmpty() }
  }
}
