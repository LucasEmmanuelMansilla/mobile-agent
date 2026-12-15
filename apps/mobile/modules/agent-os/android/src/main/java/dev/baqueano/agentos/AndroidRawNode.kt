package dev.baqueano.agentos

import android.graphics.Rect
import android.view.accessibility.AccessibilityNodeInfo
import dev.baqueano.agentos.core.Bounds
import dev.baqueano.agentos.core.NodeFlags
import dev.baqueano.agentos.core.RawNode

/**
 * Thin adapter from the platform node to the pure RawNode the SnapshotBuilder works on.
 * Every property read is an IPC-backed query, so the builder reads each one once.
 */
internal class AndroidRawNode(private val info: AccessibilityNodeInfo) : RawNode {
  override val className: String? get() = info.className?.toString()
  override val text: String? get() = info.text?.toString()
  override val contentDescription: String? get() = info.contentDescription?.toString()
  override val hintText: String? get() = info.hintText?.toString()
  override val viewIdResourceName: String? get() = info.viewIdResourceName
  override val isVisibleToUser: Boolean get() = info.isVisibleToUser

  override val boundsInScreen: Bounds
    get() = Rect().also(info::getBoundsInScreen).let { Bounds(it.left, it.top, it.right, it.bottom) }

  override val flags: NodeFlags by lazy {
    NodeFlags(
      clickable = info.isClickable,
      longClickable = info.isLongClickable,
      scrollable = info.isScrollable,
      editable = info.isEditable,
      checkable = info.isCheckable,
      checked = info.isChecked,
      focused = info.isFocused,
      selected = info.isSelected,
      enabled = info.isEnabled,
      password = info.isPassword,
    )
  }

  override val children: List<RawNode>
    get() = (0 until info.childCount).mapNotNull { info.getChild(it) }.map(::AndroidRawNode)
}
