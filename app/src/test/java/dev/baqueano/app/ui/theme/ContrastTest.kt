package dev.baqueano.app.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import org.junit.Assert.assertTrue
import org.junit.Test

class ContrastTest {

    @Test
    fun `every text color reaches 7 to 1 against its background`() {
        val pairs = mapOf(
            "text on background" to (BaqueanoColors.onBackground to BaqueanoColors.background),
            "text on surface" to (BaqueanoColors.onSurface to BaqueanoColors.surface),
            "text on button" to (BaqueanoColors.onPrimary to BaqueanoColors.primary),
        )

        pairs.forEach { (name, colors) ->
            val ratio = contrast(colors.first, colors.second)
            assertTrue("$name is $ratio:1", ratio >= 7f)
        }
    }

    /** WCAG contrast ratio. */
    private fun contrast(a: Color, b: Color): Float {
        val (darker, lighter) = listOf(a.luminance(), b.luminance()).sorted()
        return (lighter + 0.05f) / (darker + 0.05f)
    }
}
