package dev.baqueano.agentos

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import dev.baqueano.agentos.core.SnapshotJson

/**
 * The agent's eyes and hands on the OS. Perception runs on a dedicated background thread so
 * captures never block the main thread, and captures and cache warm-ups are serialized.
 */
class AgentAccessibilityService : AccessibilityService() {

  private lateinit var perceptionThread: HandlerThread
  private lateinit var perception: Handler

  /**
   * Walks the tree shortly after the screen settles so the next capture hits a warm node cache
   * (spike 01: ~100–530 ms cold vs 6–22 ms warm).
   */
  private val warmUp = Runnable {
    val start = SystemClock.elapsedRealtimeNanos()
    runCatching { Perception.capture(this) }
      .onFailure { Log.w(TAG, "warm-up failed", it) }
    Log.d(TAG, "warm-up ${(SystemClock.elapsedRealtimeNanos() - start) / 1_000_000} ms")
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    perceptionThread = HandlerThread("baqueano-perception").apply { start() }
    perception = Handler(perceptionThread.looper)
    instance = this
    isConnected = true
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (!::perception.isInitialized || event == null) return
    when (event.eventType) {
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED,
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,
      AccessibilityEvent.TYPE_WINDOWS_CHANGED -> {
        perception.removeCallbacks(warmUp)
        perception.postDelayed(warmUp, WARM_UP_DEBOUNCE_MS)
      }
    }
  }

  /** Captures the current screen on the perception thread and reports the JSON (or an error). */
  internal fun captureAsync(onResult: (Result<String>) -> Unit) {
    perception.post {
      val start = SystemClock.elapsedRealtimeNanos()
      val result = runCatching {
        val snapshot = Perception.capture(this) ?: throw NoWindowException()
        SnapshotJson.encode(snapshot).also {
          val ms = (SystemClock.elapsedRealtimeNanos() - start) / 1_000_000.0
          Log.i(TAG, "capture package=${snapshot.packageName} nodes=${snapshot.nodes.size} ms=$ms")
        }
      }
      onResult(result)
    }
  }

  override fun onInterrupt() = Unit

  override fun onUnbind(intent: Intent?): Boolean {
    disconnect()
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    disconnect()
    super.onDestroy()
  }

  private fun disconnect() {
    isConnected = false
    if (instance === this) instance = null
    if (::perceptionThread.isInitialized) perceptionThread.quitSafely()
  }

  class NoWindowException : IllegalStateException("No application window to perceive")

  companion object {
    private const val TAG = "BaqueanoPerception"
    private const val WARM_UP_DEBOUNCE_MS = 250L

    /** True while the system has the service bound (enabled by the user and running). */
    @Volatile
    var isConnected: Boolean = false
      private set

    /** The bound service, used by the JS bridge; null when disconnected. */
    @Volatile
    internal var instance: AgentAccessibilityService? = null
      private set
  }
}
