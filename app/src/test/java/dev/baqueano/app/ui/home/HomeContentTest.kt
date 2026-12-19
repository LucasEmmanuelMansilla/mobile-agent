package dev.baqueano.app.ui.home

import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertWidthIsAtLeast
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.dp
import dev.baqueano.app.agent.AssistantStatus
import dev.baqueano.app.agent.Notice
import dev.baqueano.app.ui.theme.BaqueanoTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment

@RunWith(RobolectricTestRunner::class)
class HomeContentTest {

    @get:Rule
    val composeRule = createComposeRule()

    private var clicks = 0

    @Test
    fun `says in words that it cannot talk yet`() {
        showHome()

        composeRule.onNodeWithText(STATUS).assertIsDisplayed()
    }

    @Test
    fun `talk button explains its purpose without seeing the screen`() {
        showHome()

        talkButton()
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Button))
            .assertHasClickAction()
            .assertIsEnabled()
    }

    @Test
    fun `talk button is large`() {
        showHome()

        talkButton().assertWidthIsAtLeast(200.dp).assertHeightIsAtLeast(200.dp)
    }

    @Test
    fun `talk button reports the click`() {
        showHome()

        talkButton().performScrollTo().performClick()

        assertEquals(1, clicks)
    }

    @Test
    fun `does not show a notice until there is one`() {
        showHome()

        composeRule.onNodeWithText(NOTICE).assertDoesNotExist()
    }

    @Test
    fun `brings the notice into view on a small screen`() {
        RuntimeEnvironment.setFontScale(2f)
        showHome(notice = Notice.CONVERSATION_UNAVAILABLE)

        composeRule.onNodeWithText(NOTICE).assertIsDisplayed().assertNotCutOff()
    }

    @Test
    fun `nothing is cut off with the largest text on a small screen`() {
        RuntimeEnvironment.setFontScale(2f)
        showHome()

        composeRule.onNodeWithText(STATUS).performScrollTo().assertIsDisplayed().assertNotCutOff()
        val buttonText = composeRule.onNodeWithText("Hablar", useUnmergedTree = true)
        buttonText.assertNotCutOff()
        assertEquals("The word is split", 1, buttonText.textLayout().lineCount)
        talkButton().performScrollTo().assertIsDisplayed()
    }

    private fun showHome(notice: Notice? = null) {
        composeRule.setContent {
            BaqueanoTheme {
                HomeContent(
                    state = HomeUiState(AssistantStatus.UNAVAILABLE, notice),
                    onTalkClick = { clicks++ },
                )
            }
        }
    }

    private fun talkButton() = composeRule.onNodeWithContentDescription("Hablar con Baqueano")

    /**
     * Measures each line against the available width. `hasVisualOverflow` is not reliable here: it
     * also reports text that fits, because a wrapped text is narrower than its paragraph.
     */
    private fun SemanticsNodeInteraction.assertNotCutOff() {
        val layout = textLayout()
        val availableWidth = layout.layoutInput.constraints.maxWidth

        assertFalse("Text is cut off vertically", layout.didOverflowHeight)
        repeat(layout.lineCount) { line ->
            val lineWidth = layout.getLineRight(line) - layout.getLineLeft(line)
            assertFalse("Line $line has an ellipsis", layout.isLineEllipsized(line))
            assertTrue("Line $line needs $lineWidth of $availableWidth", lineWidth <= availableWidth)
        }
    }

    private fun SemanticsNodeInteraction.textLayout(): TextLayoutResult {
        val layouts = mutableListOf<TextLayoutResult>()
        fetchSemanticsNode().config[SemanticsActions.GetTextLayoutResult].action?.invoke(layouts)
        return layouts.single()
    }

    private companion object {
        const val STATUS = "La charla todavía no está disponible"
        const val NOTICE = "Todavía no puedo conversar"
    }
}
