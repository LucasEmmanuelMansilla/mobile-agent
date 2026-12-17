package dev.baqueano.agentos

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import dev.baqueano.agentos.core.RecognitionOutcome

/**
 * Spoken question and answer: says the question, waits until it has been said (so the
 * microphone does not hear the agent), then listens once in Rioplatense Spanish.
 * One question at a time; a new one cancels the previous. Must be used from the main thread.
 */
internal class Dialog(context: Context, private val speech: Speech) {
  private val app = context.applicationContext
  private val main = Handler(Looper.getMainLooper())
  private var recognizer: SpeechRecognizer? = null
  private var pending: Pending? = null

  private class Pending(val onAnswer: (String?) -> Unit, val onUnavailable: (String) -> Unit)

  /**
   * Always says the question: someone who cannot see the screen must hear it even when they
   * have to answer with the buttons. Then answers with what was heard (null on silence), or
   * reports why voice input is unavailable (no permission, no recognizer).
   */
  fun ask(question: String, onAnswer: (String?) -> Unit, onUnavailable: (String) -> Unit) {
    cancel()
    val current = Pending(onAnswer, onUnavailable)
    pending = current
    speech.speakThen(question, interrupt = true) {
      main.post {
        if (pending !== current) return@post
        val unavailable = unavailableReason()
        if (unavailable != null) {
          settle(current) { it.onUnavailable(unavailable) }
        } else {
          listen(current, RecognitionOutcome.LOCALES.first())
        }
      }
    }
  }

  private fun unavailableReason(): String? = when {
    app.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED ->
      "E_NO_MIC_PERMISSION"
    !SpeechRecognizer.isRecognitionAvailable(app) -> "E_NO_RECOGNIZER"
    else -> null
  }

  /** Stops talking and listening; a pending question is answered with silence. */
  fun cancel() {
    val current = pending
    pending = null
    recognizer?.cancel()
    recognizer?.destroy()
    recognizer = null
    if (current != null) {
      speech.stop()
      current.onAnswer(null)
    }
  }

  private fun listen(current: Pending, locale: String) {
    val rec = SpeechRecognizer.createSpeechRecognizer(app)
    recognizer = rec
    rec.setRecognitionListener(object : RecognitionListener {
      override fun onResults(results: Bundle?) {
        val heard = RecognitionOutcome.bestTranscript(
          results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION),
        )
        settle(current) { it.onAnswer(heard) }
      }

      override fun onError(error: Int) {
        val outcome = RecognitionOutcome.ofError(error)
        val next = RecognitionOutcome.nextLocale(locale)
        // No language pack for this variant (common for es-AR): listen again with the next one.
        if (outcome == RecognitionOutcome.LANGUAGE && next != null && pending === current) {
          rec.destroy()
          return listen(current, next)
        }
        settle(current) {
          when (outcome) {
            RecognitionOutcome.SILENCE -> it.onAnswer(null)
            else -> it.onUnavailable("E_RECOGNITION_$error")
          }
        }
      }

      override fun onReadyForSpeech(params: Bundle?) = Unit
      override fun onBeginningOfSpeech() = Unit
      override fun onRmsChanged(rmsdB: Float) = Unit
      override fun onBufferReceived(buffer: ByteArray?) = Unit
      override fun onEndOfSpeech() = Unit
      override fun onPartialResults(partialResults: Bundle?) = Unit
      override fun onEvent(eventType: Int, params: Bundle?) = Unit
    })
    rec.startListening(
      Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
        .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3),
    )
  }

  /** Delivers the outcome once, only if this question is still the current one. */
  private fun settle(current: Pending, deliver: (Pending) -> Unit) {
    if (pending !== current) return
    pending = null
    recognizer?.destroy()
    recognizer = null
    deliver(current)
  }
}
