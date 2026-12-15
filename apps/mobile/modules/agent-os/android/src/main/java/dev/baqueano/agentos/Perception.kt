package dev.baqueano.agentos

import android.accessibilityservice.AccessibilityService
import android.view.WindowManager
import android.view.accessibility.AccessibilityWindowInfo
import dev.baqueano.agentos.core.BuiltSnapshot
import dev.baqueano.agentos.core.RawWindow
import dev.baqueano.agentos.core.ScreenSize
import dev.baqueano.agentos.core.SnapshotBuilder
import dev.baqueano.agentos.core.WindowKind
import dev.baqueano.agentos.core.WindowSelector
import java.util.concurrent.atomic.AtomicLong

/** Platform glue: reads the service's windows and builds a UiSnapshot with the pure core. */
internal object Perception {
  private val counter = AtomicLong()

  /** Returns null when there is no application window to perceive. */
  fun capture(service: AccessibilityService): BuiltSnapshot? {
    val windows = service.windows.map { window ->
      val root = window.root
      RawWindow(
        kind = kindOf(window.type),
        isActive = window.isActive,
        root = root?.let(::AndroidRawNode),
        packageName = root?.packageName?.toString(),
      )
    }
    val target = WindowSelector.select(windows) ?: return null
    val root = target.root ?: return null
    val metrics = service.getSystemService(WindowManager::class.java).currentWindowMetrics.bounds
    return SnapshotBuilder.buildWithSources(
      root = root,
      packageName = target.packageName ?: "unknown",
      screen = ScreenSize(metrics.width(), metrics.height()),
      id = "snap-${counter.incrementAndGet()}",
      capturedAt = System.currentTimeMillis(),
    )
  }

  private fun kindOf(type: Int) = when (type) {
    AccessibilityWindowInfo.TYPE_APPLICATION -> WindowKind.APPLICATION
    AccessibilityWindowInfo.TYPE_SYSTEM -> WindowKind.SYSTEM
    AccessibilityWindowInfo.TYPE_INPUT_METHOD -> WindowKind.INPUT_METHOD
    AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY -> WindowKind.ACCESSIBILITY_OVERLAY
    else -> WindowKind.OTHER
  }
}
