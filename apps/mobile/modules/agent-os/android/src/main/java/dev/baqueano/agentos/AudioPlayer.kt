package dev.baqueano.agentos

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.util.Base64
import android.util.Log
import java.io.File

/**
 * Plays the neural voice's audio on the accessibility stream, ducking other audio while it
 * talks, like the system voice does. One line at a time: playing a new one, or stopping, ends
 * the current one, and every line reports when it is over. Must be used from the main thread.
 */
internal class AudioPlayer(context: Context) {
  private val app = context.applicationContext
  private val audio = app.getSystemService(AudioManager::class.java)
  private val attributes = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
    .build()
  private val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
    .setAudioAttributes(attributes)
    .build()

  private var player: MediaPlayer? = null
  private var onDone: (() -> Unit)? = null

  /** Plays base64 audio of `mediaType`; `done` is called when it ends, fails or is stopped. */
  fun play(base64: String, mediaType: String, done: () -> Unit) {
    stop()
    onDone = done
    val file = File(app.cacheDir, "baqueano-voice.${extensionOf(mediaType)}")
    val started = runCatching {
      file.writeBytes(Base64.decode(base64, Base64.DEFAULT))
      MediaPlayer().apply {
        player = this
        setAudioAttributes(attributes)
        setDataSource(file.path)
        setOnPreparedListener {
          audio.requestAudioFocus(focus)
          it.start()
        }
        setOnCompletionListener { finish() }
        setOnErrorListener { _, what, extra ->
          Log.w(TAG, "playback failed: $what/$extra")
          finish()
          true
        }
        prepareAsync()
      }
    }
    started.onFailure {
      Log.w(TAG, "could not play: ${it.javaClass.simpleName}")
      finish()
    }
  }

  fun stop() = finish()

  private fun finish() {
    player?.run {
      runCatching { stop() }
      release()
    }
    player = null
    audio.abandonAudioFocusRequest(focus)
    val done = onDone
    onDone = null
    done?.invoke()
  }

  private fun extensionOf(mediaType: String) = when (mediaType) {
    "audio/wav", "audio/x-wav", "audio/wave" -> "wav"
    "audio/ogg" -> "ogg"
    else -> "mp3"
  }

  private companion object {
    const val TAG = "BaqueanoAudio"
  }
}
