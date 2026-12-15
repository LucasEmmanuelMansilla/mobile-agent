package dev.baqueano.agentos

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.view.accessibility.AccessibilityEvent

/**
 * The agent's eyes and hands on the OS. For now it only tracks whether the system has bound it;
 * perception (snapshots) and actuation (actions, gestures) come in later phases.
 */
class AgentAccessibilityService : AccessibilityService() {

  override fun onServiceConnected() {
    super.onServiceConnected()
    isConnected = true
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) = Unit

  override fun onInterrupt() = Unit

  override fun onUnbind(intent: Intent?): Boolean {
    isConnected = false
    return super.onUnbind(intent)
  }

  override fun onDestroy() {
    isConnected = false
    super.onDestroy()
  }

  companion object {
    /** True while the system has the service bound (enabled by the user and running). */
    @Volatile
    var isConnected: Boolean = false
      private set
  }
}
