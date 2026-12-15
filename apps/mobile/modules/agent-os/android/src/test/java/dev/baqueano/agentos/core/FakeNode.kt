package dev.baqueano.agentos.core

/** In-memory accessibility node for JVM tests (stands in for AccessibilityNodeInfo). */
data class FakeNode(
  override val className: String? = "android.view.View",
  override val text: String? = null,
  override val contentDescription: String? = null,
  override val hintText: String? = null,
  override val viewIdResourceName: String? = null,
  override val boundsInScreen: Bounds = Bounds(0, 0, 100, 100),
  override val isVisibleToUser: Boolean = true,
  override val flags: NodeFlags = NodeFlags(),
  override val children: List<RawNode> = emptyList(),
) : RawNode

val clickable = NodeFlags(clickable = true)
