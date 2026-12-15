package dev.baqueano.agentos.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class SnapshotJsonTest {
  private val switchNode = SnapshotNode(
    index = 2,
    key = "0000beef",
    parent = 1,
    role = "Switch",
    text = "Dark theme",
    desc = null,
    hint = null,
    resourceId = "android:id/switch_widget",
    bounds = Bounds(880, 1730, 1040, 1810),
    flags = NodeFlags(clickable = true, checkable = true, checked = true),
  )
  private val listNode = SnapshotNode(
    index = 1,
    key = "0000cafe",
    parent = null,
    role = "RecyclerView",
    text = null,
    desc = null,
    hint = null,
    resourceId = null,
    bounds = Bounds(0, 270, 1080, 2340),
    flags = NodeFlags(scrollable = true),
  )
  private val snapshot = UiSnapshotData(
    id = "snap-1",
    capturedAt = 1_797_353_810_816L,
    packageName = "com.android.settings",
    screen = ScreenSize(1080, 2460),
    nodes = listOf(listNode, switchNode),
  )

  @Test
  fun `encodes in the protocol shape and key order`() {
    val flags = { f: NodeFlags ->
      """{"clickable":${f.clickable},"longClickable":${f.longClickable},"scrollable":${f.scrollable},""" +
        """"editable":${f.editable},"checkable":${f.checkable},"checked":${f.checked},""" +
        """"focused":${f.focused},"selected":${f.selected},"enabled":${f.enabled},"password":${f.password}}"""
    }
    val expected =
      """{"id":"snap-1","capturedAt":1797353810816,"packageName":"com.android.settings",""" +
        """"screen":{"width":1080,"height":2460},"nodes":[""" +
        """{"index":1,"key":"0000cafe","role":"RecyclerView",""" +
        """"bounds":{"left":0,"top":270,"right":1080,"bottom":2340},"flags":${flags(listNode.flags)}},""" +
        """{"index":2,"key":"0000beef","parent":1,"role":"Switch","text":"Dark theme",""" +
        """"resourceId":"android:id/switch_widget",""" +
        """"bounds":{"left":880,"top":1730,"right":1040,"bottom":1810},"flags":${flags(switchNode.flags)}}""" +
        "]}"

    assertEquals(expected, SnapshotJson.encode(snapshot))
  }

  @Test
  fun `omits absent optional fields instead of writing null`() {
    assertFalse(SnapshotJson.encode(snapshot).contains("null"))
  }

  @Test
  fun `escapes quotes, backslashes and control characters, keeps unicode`() {
    val tricky = switchNode.copy(text = "Dijo \"hola\"\\ \n\t\u0001 ñ é 😀")
    val json = SnapshotJson.encode(snapshot.copy(nodes = listOf(tricky)))
    assertEquals(true, json.contains(""""text":"Dijo \"hola\"\\ \n\t\u0001 ñ é 😀""""))
  }
}
