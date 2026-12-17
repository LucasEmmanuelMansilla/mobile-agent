package dev.baqueano.agentos.core

/** What to do when the owner presses the accessibility button. */
enum class InvocationRoute {
  /** The assistant is listening in JS: hand it the press. */
  EMIT,

  /** No JS is running (process restarted, phone rebooted): start it without a screen. */
  START_HEADLESS,

  /** JS is already starting for an earlier press, which will open the conversation. */
  IGNORE,
}

/**
 * Decides where a press goes. The accessibility service outlives the JS runtime: Android
 * restarts the service on its own (after killing the process or a reboot) but nothing starts
 * JS again, so a press must be able to start it. Not thread-safe: use from the main thread.
 */
class InvocationRouter(private val now: () -> Long) {
  /** Set by JS once its assistant listens for presses; cleared when JS goes away. */
  var ready = false
    set(value) {
      field = value
      if (value) bootStartedAt = null
    }

  private var bootStartedAt: Long? = null

  fun onPressed(): InvocationRoute {
    if (ready) return InvocationRoute.EMIT
    val started = bootStartedAt
    if (started != null && now() - started < BOOT_TIMEOUT_MS) return InvocationRoute.IGNORE
    // Never started, or a start that never got ready: try again.
    bootStartedAt = now()
    return InvocationRoute.START_HEADLESS
  }

  companion object {
    /** Starting JS takes a couple of seconds; past this, the earlier start is taken as failed. */
    const val BOOT_TIMEOUT_MS = 15_000L
  }
}
