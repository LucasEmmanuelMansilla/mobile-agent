package dev.baqueano.agentos.core

/** What the chooser needs to know about a TextToSpeech voice (pure mirror of android Voice). */
data class VoiceOption(
  val name: String,
  /** BCP-47 tag, e.g. "es-US". */
  val languageTag: String,
  /** android.speech.tts.Voice quality: 100 (very low) to 500 (very high). */
  val quality: Int,
  val requiresNetwork: Boolean,
  val installed: Boolean,
)

/**
 * Picks the voice the agent speaks with. Engines default to an old embedded voice when the
 * exact locale (es-AR) is missing, which sounds like a foreigner reading Spanish; this prefers
 * the best quality installed Spanish voice, the closest accent to Rioplatense, offline first.
 */
object VoiceChooser {
  /** Lower is closer to Rioplatense Spanish. */
  private fun accentRank(tag: String): Int {
    val country = tag.substringAfter('-', "").uppercase()
    return when (country) {
      "AR", "UY" -> 0
      "419" -> 1
      "US", "MX", "CL", "CO", "PE", "VE" -> 2
      "" -> 3
      "ES" -> 5
      else -> 4
    }
  }

  fun choose(voices: List<VoiceOption>): VoiceOption? = voices
    .filter { it.installed && it.languageTag.substringBefore('-').equals("es", ignoreCase = true) }
    .sortedWith(
      compareByDescending<VoiceOption> { it.quality }
        .thenBy { accentRank(it.languageTag) }
        .thenBy { it.requiresNetwork }
        .thenBy { it.name },
    )
    .firstOrNull()
}
