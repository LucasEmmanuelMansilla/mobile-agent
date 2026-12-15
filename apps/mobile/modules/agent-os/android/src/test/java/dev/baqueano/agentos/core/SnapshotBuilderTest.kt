package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SnapshotBuilderTest {
  private val screen = ScreenSize(1080, 2460)

  private fun build(root: RawNode, maxNodes: Int = SnapshotBuilder.DEFAULT_MAX_NODES) =
    SnapshotBuilder.build(root, "com.android.settings", screen, "snap-1", 1_000L, maxNodes)

  @Test
  fun `carries the snapshot metadata`() {
    val snap = build(FakeNode(text = "x"))
    assertEquals("snap-1", snap.id)
    assertEquals(1_000L, snap.capturedAt)
    assertEquals("com.android.settings", snap.packageName)
    assertEquals(screen, snap.screen)
  }

  @Test
  fun `flattens in document order with 1-based indexes and parent links`() {
    val root = FakeNode(
      className = "android.widget.FrameLayout",
      children = listOf(
        FakeNode(
          className = "androidx.recyclerview.widget.RecyclerView",
          flags = NodeFlags(scrollable = true),
          children = listOf(
            FakeNode(
              className = "android.widget.LinearLayout",
              flags = clickable,
              children = listOf(FakeNode(className = "android.widget.TextView", text = "Display")),
            ),
          ),
        ),
      ),
    )

    val nodes = build(root).nodes

    assertEquals(listOf(1, 2, 3), nodes.map { it.index })
    assertEquals(listOf("RecyclerView", "LinearLayout", "TextView"), nodes.map { it.role })
    assertEquals(listOf(null, 1, 2), nodes.map { it.parent })
    assertEquals("Display", nodes[2].text)
  }

  @Test
  fun `collapses decorative containers and re-parents their children to the nearest kept node`() {
    val root = FakeNode(
      flags = clickable,
      text = "Row",
      children = listOf(
        FakeNode(
          className = "android.widget.FrameLayout",
          children = listOf(FakeNode(className = "android.widget.TextView", text = "Title")),
        ),
      ),
    )
    val nodes = build(root).nodes
    assertEquals(2, nodes.size)
    assertEquals(1, nodes[1].parent)
  }

  @Test
  fun `keeps nodes that only have a hint (empty search box)`() {
    val nodes = build(FakeNode(className = "android.widget.EditText", hintText = "Buscar")).nodes
    assertEquals("Buscar", nodes.single().hint)
  }

  @Test
  fun `skips invisible subtrees`() {
    val root = FakeNode(
      children = listOf(
        FakeNode(text = "visible"),
        FakeNode(isVisibleToUser = false, text = "hidden", children = listOf(FakeNode(text = "child"))),
      ),
    )
    assertEquals(listOf("visible"), build(root).nodes.map { it.text })
  }

  @Test
  fun `clips bounds to the screen and drops nodes entirely off screen`() {
    val root = FakeNode(
      children = listOf(
        FakeNode(text = "partly", boundsInScreen = Bounds(-20, 2400, 1200, 2600)),
        FakeNode(text = "gone", boundsInScreen = Bounds(0, 2500, 100, 2600)),
      ),
    )
    val nodes = build(root).nodes
    assertEquals(listOf("partly"), nodes.map { it.text })
    assertEquals(Bounds(0, 2400, 1080, 2460), nodes.single().bounds)
  }

  @Test
  fun `uses the simple class name as role, View when unknown`() {
    val root = FakeNode(className = null, text = "a", children = listOf(FakeNode(className = "Switch", text = "b")))
    assertEquals(listOf("View", "Switch"), build(root).nodes.map { it.role })
  }

  @Test
  fun `turns blank strings into absent fields`() {
    val node = build(FakeNode(text = "  ", contentDescription = "Volver", viewIdResourceName = "")).nodes.single()
    assertNull(node.text)
    assertEquals("Volver", node.desc)
    assertNull(node.resourceId)
  }

  @Test
  fun `never exports the text of a password field`() {
    val password = FakeNode(
      className = "android.widget.EditText",
      text = "hunter2",
      hintText = "Clave",
      flags = NodeFlags(editable = true, password = true),
    )
    val node = build(password).nodes.single()
    assertNull(node.text)
    assertEquals("Clave", node.hint)
    assertTrue(node.flags.password)
  }

  @Test
  fun `gives deterministic keys that differ between siblings`() {
    val root = FakeNode(
      children = listOf(
        FakeNode(className = "android.widget.TextView", text = "a", flags = clickable),
        FakeNode(className = "android.widget.TextView", text = "b", flags = clickable),
      ),
    )
    val first = build(root).nodes.map { it.key }
    val second = build(root).nodes.map { it.key }
    assertEquals(first, second)
    assertEquals(2, first.toSet().size)
    assertTrue(first.all { it.matches(Regex("[0-9a-f]{8}")) })
  }

  @Test
  fun `keeps the raw source of every index so actions hit the exact node`() {
    val title = FakeNode(className = "android.widget.TextView", text = "Display")
    val row = FakeNode(flags = clickable, children = listOf(FakeNode(children = listOf(title))))
    val built = SnapshotBuilder.buildWithSources(row, "com.android.settings", screen, "snap-1", 1_000L)
    assertEquals(listOf(1, 2), built.data.nodes.map { it.index })
    assertTrue(built.sources[1] === row)
    assertTrue(built.sources[2] === title)
  }

  @Test
  fun `caps the number of nodes`() {
    val root = FakeNode(children = (1..10).map { FakeNode(text = "item $it") })
    assertEquals(listOf("item 1", "item 2", "item 3"), build(root, maxNodes = 3).nodes.map { it.text })
  }
}
