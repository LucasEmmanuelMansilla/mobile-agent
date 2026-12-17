package dev.baqueano.agentos

import android.app.Application
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext

/**
 * Starts Baqueano's JS without opening any screen, for a press of the accessibility button when
 * no JS is running (Android killed the process, or the phone rebooted). Runs in this process,
 * which the accessibility service keeps alive: no extra service, so none of Android's limits on
 * starting services from the background apply. The task opens the conversation and lasts as
 * long as it does; JS then stays up and listens for later presses.
 */
internal object HeadlessStarter {
  /** Registered in JS with AppRegistry.registerHeadlessTask (apps/mobile/index.ts). */
  const val TASK = "BaqueanoInvoke"

  /** Must be called on the main thread. */
  fun start(application: Application) {
    val host = (application as ReactApplication).reactHost ?: error("No ReactHost")
    val current = host.currentReactContext
    if (current != null) {
      runTask(current)
      return
    }
    host.addReactInstanceEventListener(
      object : ReactInstanceEventListener {
        override fun onReactContextInitialized(context: ReactContext) {
          host.removeReactInstanceEventListener(this)
          runTask(context)
        }
      },
    )
    host.start()
  }

  private fun runTask(context: ReactContext) {
    UiThreadUtil.runOnUiThread {
      HeadlessJsTaskContext.getInstance(context).startTask(
        // No timeout (a conversation can take minutes); allowed with any app in front, ours too.
        HeadlessJsTaskConfig(TASK, Arguments.createMap(), 0, true),
      )
    }
  }
}
