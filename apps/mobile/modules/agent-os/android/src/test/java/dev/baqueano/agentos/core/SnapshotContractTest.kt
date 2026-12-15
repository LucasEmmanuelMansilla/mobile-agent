package dev.baqueano.agentos.core

import com.fasterxml.jackson.databind.ObjectMapper
import com.networknt.schema.JsonSchema
import com.networknt.schema.JsonSchemaFactory
import com.networknt.schema.SpecVersion
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The JSON produced on the Kotlin side must satisfy the very same schema the TypeScript side
 * parses with (packages/protocol/schema/ui-snapshot.schema.json).
 */
class SnapshotContractTest {
  private val schema: JsonSchema by lazy {
    val dir = System.getProperty("baqueano.protocolSchemaDir")
      ?: error("baqueano.protocolSchemaDir is not set (see build.gradle testOptions)")
    val text = File(dir, "ui-snapshot.schema.json").readText()
    JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012).getSchema(text)
  }
  private val mapper = ObjectMapper()

  private fun errorsOf(json: String) = schema.validate(mapper.readTree(json)).map { it.message }

  private val realisticTree = FakeNode(
    className = "android.widget.FrameLayout",
    boundsInScreen = Bounds(0, 0, 1080, 2460),
    children = listOf(
      FakeNode(
        className = "androidx.recyclerview.widget.RecyclerView",
        flags = NodeFlags(scrollable = true),
        boundsInScreen = Bounds(0, 270, 1080, 2340),
        children = listOf(
          FakeNode(
            className = "android.widget.LinearLayout",
            flags = clickable,
            boundsInScreen = Bounds(0, 1700, 1080, 1840),
            children = listOf(
              FakeNode(className = "android.widget.TextView", text = "Dark theme"),
              FakeNode(
                className = "android.widget.Switch",
                viewIdResourceName = "android:id/switch_widget",
                flags = NodeFlags(clickable = true, checkable = true, checked = true),
                boundsInScreen = Bounds(880, 1730, 1040, 1810),
              ),
            ),
          ),
          FakeNode(
            className = "android.widget.EditText",
            text = "secreto",
            hintText = "Clave",
            flags = NodeFlags(editable = true, password = true, focused = true),
            boundsInScreen = Bounds(-10, 2300, 1100, 2500),
          ),
          FakeNode(className = "android.widget.TextView", text = "Dijo \"hola\" ñ 😀\n"),
        ),
      ),
    ),
  )

  @Test
  fun `a realistic snapshot built on the Kotlin side satisfies the protocol schema`() {
    val snapshot = SnapshotBuilder.build(
      realisticTree,
      "com.android.settings",
      ScreenSize(1080, 2460),
      "snap-contract",
      1_797_353_810_816L,
    )
    val json = SnapshotJson.encode(snapshot)

    assertEquals(emptyList<String>(), errorsOf(json))
    assertTrue("password text must never leave the device", !json.contains("secreto"))
  }

  @Test
  fun `the validator really enforces the contract (guards against a vacuous pass)`() {
    val invalid = """{"id":"x","capturedAt":0,"packageName":"p","screen":{"width":1,"height":1},""" +
      """"nodes":[{"index":0,"key":"k","role":"View","bounds":{"left":-1,"top":0,"right":1,"bottom":1},""" +
      """"flags":{"clickable":false}}]}"""
    assertTrue(errorsOf(invalid).isNotEmpty())
  }
}
