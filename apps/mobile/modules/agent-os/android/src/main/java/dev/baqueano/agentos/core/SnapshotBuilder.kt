package dev.baqueano.agentos.core

/**
 * Turns a raw accessibility tree into the flat UiSnapshot the agent reasons about:
 * - pre-order, 1-based indexes; each node points to its nearest kept ancestor;
 * - invisible subtrees and nodes entirely off screen are dropped, bounds are clipped;
 * - decorative containers (no interaction, no text) are collapsed;
 * - password text never leaves this function (defense in depth; JS masks it too);
 * - at most `maxNodes` nodes, to bound payload size and LLM tokens.
 */
object SnapshotBuilder {
  const val DEFAULT_MAX_NODES = 400

  fun build(
    root: RawNode,
    packageName: String,
    screen: ScreenSize,
    id: String,
    capturedAt: Long,
    maxNodes: Int = DEFAULT_MAX_NODES,
  ): UiSnapshotData = buildWithSources(root, packageName, screen, id, capturedAt, maxNodes).data

  /** Like [build], also returning the raw node behind every index (actions target them). */
  fun buildWithSources(
    root: RawNode,
    packageName: String,
    screen: ScreenSize,
    id: String,
    capturedAt: Long,
    maxNodes: Int = DEFAULT_MAX_NODES,
  ): BuiltSnapshot {
    val nodes = mutableListOf<SnapshotNode>()
    val sources = mutableMapOf<Int, RawNode>()

    fun visit(node: RawNode, keptParent: Int?, path: String) {
      if (nodes.size >= maxNodes || !node.isVisibleToUser) return
      val bounds = clip(node.boundsInScreen, screen) ?: return

      val role = simpleName(node.className)
      val text = if (node.flags.password) null else node.text.nonBlank()
      val desc = node.contentDescription.nonBlank()
      val hint = node.hintText.nonBlank()
      val resourceId = node.viewIdResourceName.nonBlank()

      var parentOfChildren = keptParent
      if (node.flags.isInteractive || text != null || desc != null || hint != null) {
        val index = nodes.size + 1
        nodes += SnapshotNode(
          index = index,
          key = fnv1a("$role|${resourceId.orEmpty()}|$path"),
          parent = keptParent,
          role = role,
          text = text,
          desc = desc,
          hint = hint,
          resourceId = resourceId,
          bounds = bounds,
          flags = node.flags,
        )
        sources[index] = node
        parentOfChildren = index
      }
      node.children.forEachIndexed { i, child -> visit(child, parentOfChildren, "$path.$i") }
    }

    visit(root, keptParent = null, path = "0")
    return BuiltSnapshot(UiSnapshotData(id, capturedAt, packageName, screen, nodes), sources)
  }

  private fun clip(b: Bounds, screen: ScreenSize): Bounds? {
    val clipped = Bounds(
      left = b.left.coerceIn(0, screen.width),
      top = b.top.coerceIn(0, screen.height),
      right = b.right.coerceIn(0, screen.width),
      bottom = b.bottom.coerceIn(0, screen.height),
    )
    return if (clipped.right > clipped.left && clipped.bottom > clipped.top) clipped else null
  }

  private fun simpleName(className: String?): String =
    className?.substringAfterLast('.')?.ifBlank { null } ?: "View"

  private fun String?.nonBlank(): String? = this?.takeIf { it.isNotBlank() }

  /** 32-bit FNV-1a over UTF-16 code units, as 8 hex chars (same scheme as the TS fingerprint). */
  private fun fnv1a(input: String): String {
    var hash = 0x811c9dc5.toInt()
    for (ch in input) {
      hash = hash xor ch.code
      hash *= 0x01000193
    }
    return "%08x".format(hash)
  }
}
