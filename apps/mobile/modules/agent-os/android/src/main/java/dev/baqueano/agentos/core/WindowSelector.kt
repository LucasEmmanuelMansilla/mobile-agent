package dev.baqueano.agentos.core

enum class WindowKind { APPLICATION, SYSTEM, INPUT_METHOD, ACCESSIBILITY_OVERLAY, OTHER }

data class RawWindow(
  val kind: WindowKind,
  val isActive: Boolean,
  val root: RawNode?,
  val packageName: String? = null,
)

/**
 * Chooses which window the agent perceives: the active application window, else the first
 * application window with content. Accessibility overlays (our own bubble and highlight layer)
 * are never perceived, so the agent does not read or tap its own UI (spike 03, rule 5).
 */
object WindowSelector {
  fun select(windows: List<RawWindow>): RawWindow? {
    val applications = windows.filter { it.kind == WindowKind.APPLICATION && it.root != null }
    return applications.firstOrNull { it.isActive } ?: applications.firstOrNull()
  }
}
