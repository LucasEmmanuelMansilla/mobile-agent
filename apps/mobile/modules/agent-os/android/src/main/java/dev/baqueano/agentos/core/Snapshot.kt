package dev.baqueano.agentos.core

// Pure JVM model of the UiSnapshot contract (packages/protocol). No android.* imports here.

data class Bounds(val left: Int, val top: Int, val right: Int, val bottom: Int)

data class NodeFlags(
  val clickable: Boolean = false,
  val longClickable: Boolean = false,
  val scrollable: Boolean = false,
  val editable: Boolean = false,
  val checkable: Boolean = false,
  val checked: Boolean = false,
  val focused: Boolean = false,
  val selected: Boolean = false,
  val enabled: Boolean = true,
  val password: Boolean = false,
) {
  val isInteractive: Boolean
    get() = clickable || longClickable || scrollable || editable || checkable
}

data class ScreenSize(val width: Int, val height: Int)

data class SnapshotNode(
  val index: Int,
  val key: String,
  val parent: Int?,
  val role: String,
  val text: String?,
  val desc: String?,
  val hint: String?,
  val resourceId: String?,
  val bounds: Bounds,
  val flags: NodeFlags,
)

data class UiSnapshotData(
  val id: String,
  val capturedAt: Long,
  val packageName: String,
  val screen: ScreenSize,
  val nodes: List<SnapshotNode>,
)

/** A snapshot plus the raw node behind each index, so actions can target the exact node. */
data class BuiltSnapshot(val data: UiSnapshotData, val sources: Map<Int, RawNode>)

/** What the builder needs from an accessibility node; the Android adapter wraps AccessibilityNodeInfo. */
interface RawNode {
  val className: String?
  val text: String?
  val contentDescription: String?
  val hintText: String?
  val viewIdResourceName: String?
  val boundsInScreen: Bounds
  val isVisibleToUser: Boolean
  val flags: NodeFlags
  val children: List<RawNode>
}
