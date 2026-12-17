package dev.baqueano.agentos

import android.accessibilityservice.AccessibilityButtonController
import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.graphics.Rect
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import dev.baqueano.agentos.core.Bounds
import dev.baqueano.agentos.core.BuiltSnapshot
import dev.baqueano.agentos.core.OverlayView
import dev.baqueano.agentos.core.ScreenSize
import dev.baqueano.agentos.core.ActionGuard
import dev.baqueano.agentos.core.DeviceCommand
import dev.baqueano.agentos.core.GuardContext
import dev.baqueano.agentos.core.GuardDecision
import dev.baqueano.agentos.core.HardStop
import dev.baqueano.agentos.core.InvocationRoute
import dev.baqueano.agentos.core.InvocationRouter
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

  private val main by lazy { Handler(mainLooper) }

  /** On-screen bubble + highlight; touched only from the main thread. */
  private val overlay by lazy {
    OverlayController(this) {
      hardStop.engage() // refuse native actions right now, even if JS is busy
      onStopPressed?.invoke()
    }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    perceptionThread = HandlerThread("baqueano-perception").apply { start() }
    perception = Handler(perceptionThread.looper)
    instance = this
    isConnected = true
    accessibilityButtonController.registerAccessibilityButtonCallback(invokeCallback)
  }

  /** The system accessibility button (or the owner's shortcut) invokes Baqueano from anywhere. */
  private val invokeCallback = object : AccessibilityButtonController.AccessibilityButtonCallback() {
    override fun onClicked(controller: AccessibilityButtonController) {
      when (router.onPressed()) {
        InvocationRoute.EMIT -> onInvoked?.invoke()
        InvocationRoute.START_HEADLESS -> startHeadless()
        InvocationRoute.IGNORE -> Log.i(TAG, "invoke ignored: JS is starting")
      }
    }
  }

  /** No JS is listening: start it without a screen; its task opens the conversation. */
  private fun startHeadless() {
    Log.i(TAG, "invoke: starting JS without a screen")
    runCatching { HeadlessStarter.start(application) }
      .onFailure { Log.w(TAG, "could not start JS: ${it.javaClass.simpleName}: ${it.message}") }
  }

  internal fun showOverlay() = main.post { overlay.show() }

  internal fun hideOverlay() = main.post { overlay.hide() }

  /** Big Yes/No sheet; the pressed answer goes to [onConfirmationAnswer]. */
  internal fun showConfirmation(question: String, app: String, detail: String?) = main.post {
    overlay.showConfirmation(
      OverlayController.ConfirmationRequest(question, app, detail) { onConfirmationAnswer?.invoke(it) },
    )
  }

  internal fun hideConfirmation() = main.post { overlay.hideConfirmation() }

  /** Updates the bubble and highlights the target node of the last capture, if any. */
  internal fun updateOverlay(view: OverlayView) = main.post {
    val node = view.targetIndex?.let { (lastCapture?.sources?.get(it) as? AndroidRawNode)?.info }
    val bounds = node?.takeIf { it.refresh() }?.let {
      Rect().also(it::getBoundsInScreen).let { r -> Bounds(r.left, r.top, r.right, r.bottom) }
    }
    val metrics = getSystemService(WindowManager::class.java).currentWindowMetrics.bounds
    overlay.update(view, bounds, ScreenSize(metrics.width(), metrics.height()))
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (!::perception.isInitialized || event == null) return
    if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && event.packageName != packageName) {
      main.post { overlay.clearTarget() }
    }
    when (event.eventType) {
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED,
      AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED,
      AccessibilityEvent.TYPE_WINDOWS_CHANGED -> {
        perception.removeCallbacks(warmUp)
        perception.postDelayed(warmUp, WARM_UP_DEBOUNCE_MS)
      }
    }
  }

  /**
   * The last capture handed to the agent: `tap [n]` refers to its indexes. Warm-ups never
   * replace it, so indexes always match the screen the agent actually reasoned about.
   */
  @Volatile
  private var lastCapture: BuiltSnapshot? = null

  private val actuation by lazy { Actuation(this, hardStop) }
  private val system by lazy { SystemActions(this) }

  /** Captures the current screen on the perception thread and reports the JSON (or an error). */
  internal fun captureAsync(onResult: (Result<String>) -> Unit) {
    perception.post {
      val start = SystemClock.elapsedRealtimeNanos()
      val result = runCatching {
        val built = Perception.capture(this) ?: throw NoWindowException()
        lastCapture = built
        val snapshot = built.data
        SnapshotJson.encode(snapshot).also {
          val ms = (SystemClock.elapsedRealtimeNanos() - start) / 1_000_000.0
          // Counts only, never content: enough to tell whether a field reached the agent.
          val editable = snapshot.nodes.count { it.flags.editable }
          Log.i(TAG, "capture package=${snapshot.packageName} nodes=${snapshot.nodes.size} editable=$editable ms=$ms")
        }
      }
      onResult(result)
    }
  }

  /**
   * Performs a command on the perception thread (serialized with captures). Succeeds with what
   * Android answered to a system action, if anything.
   */
  internal fun performAsync(command: DeviceCommand, onResult: (Result<String?>) -> Unit) {
    perception.post {
      val log = { result: Result<*> ->
        Log.i(TAG, "act $command -> ${result.exceptionOrNull()?.message ?: "ok"}")
      }
      if (command is DeviceCommand.System) {
        val context = GuardContext(
          foregroundPackage = rootInActiveWindow?.packageName?.toString(),
          target = null,
          stopped = hardStop.isEngaged,
        )
        val decision = ActionGuard.check(command, context)
        val result = if (decision is GuardDecision.Reject) {
          Result.failure(IllegalStateException(decision.reason))
        } else {
          system.perform(command)
        }
        log(result)
        onResult(result)
        return@post
      }
      actuation.perform(command, lastCapture) { result ->
        log(result)
        onResult(result.map { null })
      }
    }
  }

  override fun onInterrupt() = Unit

  override fun onUnbind(intent: Intent?): Boolean {
    accessibilityButtonController.unregisterAccessibilityButtonCallback(invokeCallback)
    disconnect()
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    disconnect()
    super.onDestroy()
  }

  private fun disconnect() {
    main.post { overlay.hide() }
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

    /** Native kill switch shared by the JS bridge and the overlay STOP button. */
    val hardStop = HardStop()

    /** Set by the JS bridge to forward overlay STOP presses to the runtime. */
    @Volatile
    internal var onStopPressed: (() -> Unit)? = null

    /** Set by the JS bridge to forward accessibility button presses (invocations). */
    internal var onInvoked: (() -> Unit)? = null

    /** Where presses go: to JS when it listens, else they start it. Main thread only. */
    internal val router = InvocationRouter { SystemClock.elapsedRealtime() }

    /** Set by the JS bridge to forward confirmation sheet presses. */
    internal var onConfirmationAnswer: ((Boolean) -> Unit)? = null

    /** The bound service, used by the JS bridge; null when disconnected. */
    @Volatile
    internal var instance: AgentAccessibilityService? = null
      private set
  }
}
