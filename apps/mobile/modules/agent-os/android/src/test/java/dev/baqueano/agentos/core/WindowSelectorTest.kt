package dev.baqueano.agentos.core

import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Test

class WindowSelectorTest {
  private val settings = FakeNode(text = "Settings")
  private val whatsapp = FakeNode(text = "WhatsApp")
  private val bubble = FakeNode(text = "STOP")

  @Test
  fun `picks the active application window`() {
    val windows = listOf(
      RawWindow(WindowKind.SYSTEM, isActive = false, root = FakeNode(text = "status bar")),
      RawWindow(WindowKind.APPLICATION, isActive = false, root = whatsapp),
      RawWindow(WindowKind.APPLICATION, isActive = true, root = settings),
    )
    assertSame(settings, WindowSelector.select(windows)?.root)
  }

  @Test
  fun `never picks our own overlay, even when it is the active window`() {
    val windows = listOf(
      RawWindow(WindowKind.ACCESSIBILITY_OVERLAY, isActive = true, root = bubble),
      RawWindow(WindowKind.APPLICATION, isActive = false, root = settings),
    )
    assertSame(settings, WindowSelector.select(windows)?.root)
  }

  @Test
  fun `falls back to the first application window with content`() {
    val windows = listOf(
      RawWindow(WindowKind.INPUT_METHOD, isActive = false, root = FakeNode(text = "keyboard")),
      RawWindow(WindowKind.APPLICATION, isActive = false, root = null),
      RawWindow(WindowKind.APPLICATION, isActive = false, root = whatsapp),
    )
    assertSame(whatsapp, WindowSelector.select(windows)?.root)
  }

  @Test
  fun `returns null when there is no application window`() {
    val windows = listOf(
      RawWindow(WindowKind.SYSTEM, isActive = true, root = FakeNode()),
      RawWindow(WindowKind.ACCESSIBILITY_OVERLAY, isActive = false, root = bubble),
    )
    assertNull(WindowSelector.select(windows))
  }
}
