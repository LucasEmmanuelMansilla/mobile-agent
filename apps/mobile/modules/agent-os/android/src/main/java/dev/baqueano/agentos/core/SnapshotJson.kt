package dev.baqueano.agentos.core

/**
 * Dependency-free JSON encoder for UiSnapshotData, in the exact shape and key order of the
 * protocol. Optional fields are omitted when absent (the protocol accepts missing, not null).
 */
object SnapshotJson {
  fun encode(snapshot: UiSnapshotData): String = buildString {
    append('{')
    field("id"); string(snapshot.id); append(',')
    field("capturedAt"); append(snapshot.capturedAt); append(',')
    field("packageName"); string(snapshot.packageName); append(',')
    field("screen")
    append("{\"width\":").append(snapshot.screen.width)
    append(",\"height\":").append(snapshot.screen.height).append('}').append(',')
    field("nodes")
    append('[')
    snapshot.nodes.forEachIndexed { i, node ->
      if (i > 0) append(',')
      node(node)
    }
    append("]}")
  }

  private fun StringBuilder.node(node: SnapshotNode) {
    append('{')
    field("index"); append(node.index); append(',')
    field("key"); string(node.key); append(',')
    node.parent?.let { field("parent"); append(it); append(',') }
    field("role"); string(node.role); append(',')
    optional("text", node.text)
    optional("desc", node.desc)
    optional("hint", node.hint)
    optional("resourceId", node.resourceId)
    val b = node.bounds
    field("bounds")
    append("{\"left\":").append(b.left).append(",\"top\":").append(b.top)
    append(",\"right\":").append(b.right).append(",\"bottom\":").append(b.bottom).append("},")
    field("flags")
    val f = node.flags
    append('{')
    listOf(
      "clickable" to f.clickable,
      "longClickable" to f.longClickable,
      "scrollable" to f.scrollable,
      "editable" to f.editable,
      "checkable" to f.checkable,
      "checked" to f.checked,
      "focused" to f.focused,
      "selected" to f.selected,
      "enabled" to f.enabled,
      "password" to f.password,
    ).forEachIndexed { i, (name, value) ->
      if (i > 0) append(',')
      field(name); append(value)
    }
    append("}}")
  }

  private fun StringBuilder.field(name: String) {
    string(name)
    append(':')
  }

  private fun StringBuilder.optional(name: String, value: String?) {
    if (value == null) return
    field(name)
    string(value)
    append(',')
  }

  private fun StringBuilder.string(value: String) {
    append('"')
    for (ch in value) {
      when {
        ch == '"' -> append("\\\"")
        ch == '\\' -> append("\\\\")
        ch == '\n' -> append("\\n")
        ch == '\r' -> append("\\r")
        ch == '\t' -> append("\\t")
        ch.code < 0x20 -> append("\\u%04x".format(ch.code))
        else -> append(ch)
      }
    }
    append('"')
  }
}
