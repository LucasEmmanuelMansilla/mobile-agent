package dev.baqueano.app.voice

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.util.Log
import androidx.annotation.StringRes
import dagger.hilt.android.qualifiers.ApplicationContext
import dev.baqueano.app.R
import dev.baqueano.app.agent.Notice
import dev.baqueano.app.agent.NoticeSpeaker
import javax.inject.Inject
import javax.inject.Singleton

/** Says notices with the phone's own voice, which works without network. */
@Singleton
class SystemNoticeSpeaker @Inject constructor(
    @param:ApplicationContext private val context: Context,
    private val voiceSelector: SpanishVoiceSelector,
) : NoticeSpeaker {

    private val mainThread = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var isReady = false
    private var pending: Notice? = null

    override fun speak(notice: Notice) {
        pending = notice
        if (isReady) sayPending() else startEngine()
    }

    override fun stop() {
        pending = null
        if (isReady) engine?.stop()
    }

    private fun startEngine() {
        if (engine != null) return
        // Posted because the engine may answer before its constructor returns.
        engine = TextToSpeech(context) { status -> mainThread.post { onEngineStarted(status) } }
    }

    private fun onEngineStarted(status: Int) {
        if (status != TextToSpeech.SUCCESS) {
            discardEngine("the engine did not start")
            return
        }
        isReady = true
        sayPending()
    }

    private fun sayPending() {
        val notice = pending ?: return
        pending = null

        val engine = engine ?: return
        // Chosen every time: the person may install a Spanish voice while the app is open.
        val voice = voiceSelector.select(engine.voices.orEmpty())
        if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS) {
            Log.w(TAG, "Notice not spoken: no Spanish voice available")
            return
        }
        val result = engine.speak(context.getString(notice.phrase), TextToSpeech.QUEUE_FLUSH, null, notice.name)
        if (result != TextToSpeech.SUCCESS) discardEngine("the engine rejected it")
    }

    /** Drops a broken engine, so the next notice starts a new one. */
    private fun discardEngine(reason: String) {
        Log.w(TAG, "Notice not spoken: $reason")
        engine?.shutdown()
        engine = null
        isReady = false
        pending = null
    }

    @get:StringRes
    private val Notice.phrase: Int
        get() = when (this) {
            Notice.CONVERSATION_UNAVAILABLE -> R.string.notice_conversation_unavailable
        }

    private companion object {
        const val TAG = "NoticeSpeaker"
    }
}
