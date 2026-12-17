package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ActionDecoderTest {
  // Expo hands JS numbers over as Double.
  private fun ok(map: Map<String, Any?>) = ActionDecoder.decode(map).getOrThrow()
  private fun error(map: Map<String, Any?>) = ActionDecoder.decode(map).exceptionOrNull()?.message.orEmpty()

  @Test
  fun `decodes taps on a node index`() {
    assertEquals(DeviceCommand.Tap(3), ok(mapOf("kind" to "tap", "target" to mapOf("index" to 3.0))))
  }

  @Test
  fun `decodes typing, submit defaults to false`() {
    assertEquals(
      DeviceCommand.Type(5, "auriculares", submit = false),
      ok(mapOf("kind" to "type", "target" to mapOf("index" to 5.0), "text" to "auriculares")),
    )
    assertEquals(
      DeviceCommand.Type(5, "x", submit = true),
      ok(mapOf("kind" to "type", "target" to mapOf("index" to 5.0), "text" to "x", "submit" to true)),
    )
  }

  @Test
  fun `decodes scrolls with or without a target`() {
    assertEquals(DeviceCommand.Scroll(Direction.DOWN, null), ok(mapOf("kind" to "scroll", "direction" to "down")))
    assertEquals(
      DeviceCommand.Scroll(Direction.LEFT, 2),
      ok(mapOf("kind" to "scroll", "direction" to "left", "target" to mapOf("index" to 2.0))),
    )
  }

  @Test
  fun `decodes global actions and app launches`() {
    assertEquals(DeviceCommand.Back, ok(mapOf("kind" to "back")))
    assertEquals(DeviceCommand.Home, ok(mapOf("kind" to "home")))
    assertEquals(
      DeviceCommand.LaunchApp("com.android.settings"),
      ok(mapOf("kind" to "launchApp", "packageName" to "com.android.settings")),
    )
  }

  @Test
  fun `rejects malformed actions with a clear message`() {
    assertEquals("Unsupported action kind: fly", error(mapOf("kind" to "fly")))
    assertEquals("Missing target.index", error(mapOf("kind" to "tap")))
    assertEquals("Missing text", error(mapOf("kind" to "type", "target" to mapOf("index" to 1.0))))
    assertEquals("Invalid scroll direction: sideways", error(mapOf("kind" to "scroll", "direction" to "sideways")))
    assertEquals("Missing packageName", error(mapOf("kind" to "launchApp")))
    assertEquals("Missing kind", error(emptyMap()))
  }

  @Test
  fun `rejects non-integer or non-positive indexes`() {
    assertTrue(error(mapOf("kind" to "tap", "target" to mapOf("index" to 1.5))).contains("index"))
    assertTrue(error(mapOf("kind" to "tap", "target" to mapOf("index" to 0.0))).contains("index"))
  }

  @Test
  fun `wait is handled by the JS clock, never sent to native`() {
    assertEquals("Unsupported action kind: wait", error(mapOf("kind" to "wait", "ms" to 500.0)))
  }

  @Test
  fun `a typed text never shows up in logs, only its length`() {
    val shown = DeviceCommand.Type(index = 54, text = "llego tarde", submit = false).toString()
    assertFalse(shown.contains("llego"))
    assertTrue(shown.contains("chars=11"))
  }

  @Test
  fun `decodes system actions done through Android`() {
    assertEquals(DeviceCommand.OpenApp("Calculadora"), ok(mapOf("kind" to "openApp", "name" to "Calculadora")))
    assertEquals(DeviceCommand.OpenSettings("wifi"), ok(mapOf("kind" to "openSettings", "page" to "wifi")))
    assertEquals(
      DeviceCommand.SetVolume("media", 60, null),
      ok(mapOf("kind" to "setVolume", "stream" to "media", "level" to 60.0)),
    )
    assertEquals(
      DeviceCommand.SetVolume("ring", null, Direction.DOWN),
      ok(mapOf("kind" to "setVolume", "stream" to "ring", "direction" to "down")),
    )
    assertEquals(DeviceCommand.Flashlight(true), ok(mapOf("kind" to "flashlight", "on" to true)))
    assertEquals(DeviceCommand.DeviceStatus, ok(mapOf("kind" to "deviceStatus")))
  }

  @Test
  fun `rejects system actions with unknown pages, streams or missing values`() {
    assertTrue(error(mapOf("kind" to "openSettings", "page" to "developer")).contains("Invalid page"))
    assertTrue(error(mapOf("kind" to "setVolume", "stream" to "music", "level" to 5.0)).contains("Invalid stream"))
    assertTrue(error(mapOf("kind" to "setVolume", "stream" to "media")).contains("level or direction"))
    assertTrue(error(mapOf("kind" to "flashlight")).contains("Missing on"))
  }

  @Test
  fun `keeps app names out of the logs`() {
    assertFalse(DeviceCommand.OpenApp("Tinder").toString().contains("Tinder"))
  }
}
