package dev.baqueano.agentos

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import dev.baqueano.agentos.core.SpeechText
import dev.baqueano.agentos.core.VoiceChooser
import dev.baqueano.agentos.core.VoiceOption
import java.util.Locale
import java.util.concurrent.atomic.AtomicInteger

/**
 * The system voice, Baqueano's fallback when the neural voice fails: TextToSpeech in
 * Rioplatense Spanish when available, on the accessibility
 * audio stream, ducking other audio while it talks. Utterances sent before the engine is ready
 * are queued and spoken once it is.
 */
internal class Speech(context: Context) {
  private val app = context.applicationContext
  private val audio = app.getSystemService(AudioManager::class.java)
  private val attributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
    .build()
  private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
    .setAudioAttributes(attributes)
    .build()

  private val ids = AtomicInteger()
  private val pending = mutableListOf<Triple<String, Boolean, (() -> Unit)?>>()
  /** Callbacks waiting for a given utterance to finish (speakThen). */
  private val whenDone = java.util.concurrent.ConcurrentHashMap<String, () -> Unit>()
  private var ready = false
  private val tts: TextToSpeech = TextToSpeech(app) { status -> onInit(status) }

  private fun onInit(status: Int) {
    if (status != TextToSpeech.SUCCESS) {
      Log.w(TAG, "TextToSpeech init failed: $status")
      return
    }
    tts.setAudioAttributes(attributes)
    tts.language = SPANISH.firstOrNull { tts.isLanguageAvailable(it) >= TextToSpeech.LANG_AVAILABLE }
      ?: Locale.getDefault()
    chooseVoice()
    tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
      override fun onStart(utteranceId: String?) = Unit
      override fun onDone(utteranceId: String?) = finished(utteranceId)
      @Deprecated("Deprecated in Java")
      override fun onError(utteranceId: String?) = finished(utteranceId)
      override fun onStop(utteranceId: String?, interrupted: Boolean) = finished(utteranceId)
    })
    val queued = synchronized(pending) { ready = true; pending.toList().also { pending.clear() } }
    queued.forEach { (text, interrupt, then) -> speakNow(text, interrupt, then) }
  }

  /**
   * Setting only the language leaves the engine's default voice, which for a missing es-AR is an
   * old embedded voice with a foreign accent; pick the best Spanish voice explicitly.
   */
  private fun chooseVoice() {
    val voices = tts.voices.orEmpty()
    val options = voices.map { voice ->
      VoiceOption(
        name = voice.name,
        languageTag = voice.locale.toLanguageTag(),
        quality = voice.quality,
        requiresNetwork = voice.isNetworkConnectionRequired,
        installed = voice.features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) != true,
      )
    }
    val chosen = VoiceChooser.choose(options)
    voices.firstOrNull { it.name == chosen?.name }?.let { tts.voice = it }
    val spanish = options.filter { it.languageTag.startsWith("es") }.joinToString { option ->
      val flags = listOfNotNull("net".takeIf { option.requiresNetwork }, "missing".takeIf { !option.installed })
      "${option.name}(${option.quality}${flags.joinToString("") { ",$it" }})"
    }
    Log.i(TAG, "voice=${tts.voice?.name} spanish=[$spanish]")
  }

  /** Says `raw` (cleaned for the voice); `interrupt` cuts whatever is being said first. */
  fun speak(raw: String, interrupt: Boolean) = speakThen(raw, interrupt, null)

  /**
   * Says `raw`, then calls `then` once it has been said (or could not be): a question must be
   * heard in full before the microphone opens, or the recognizer hears the agent itself.
   */
  fun speakThen(raw: String, interrupt: Boolean, then: (() -> Unit)?) {
    val text = SpeechText.clean(raw) ?: return run { then?.invoke() }
    synchronized(pending) {
      if (!ready) {
        if (interrupt) pending.clear()
        pending += Triple(text, interrupt, then)
        return
      }
    }
    speakNow(text, interrupt, then)
  }

  /** Stops talking; everyone waiting for a line to finish is told it is over. */
  fun stop() {
    val waiting = synchronized(pending) {
      pending.mapNotNull { it.third }.also { pending.clear() }
    } + whenDone.values.toList()
    whenDone.clear()
    tts.stop()
    audio.abandonAudioFocusRequest(focus)
    waiting.forEach { it() }
  }

  fun shutdown() {
    stop()
    tts.shutdown()
  }

  private fun speakNow(text: String, interrupt: Boolean, then: (() -> Unit)?) {
    audio.requestAudioFocus(focus)
    val mode = if (interrupt) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD
    val id = "baqueano-${ids.incrementAndGet()}"
    if (then != null) whenDone[id] = then
    if (tts.speak(text, mode, null, id) != TextToSpeech.SUCCESS) finished(id)
  }

  private fun finished(utteranceId: String?) {
    releaseFocusWhenQuiet()
    utteranceId?.let { whenDone.remove(it) }?.invoke()
  }

  private fun releaseFocusWhenQuiet() {
    if (!tts.isSpeaking) audio.abandonAudioFocusRequest(focus)
  }

  private companion object {
    const val TAG = "BaqueanoSpeech"
    val SPANISH = listOf(Locale("es", "AR"), Locale("es", "US"), Locale("es", "419"), Locale("es"))
  }
}
