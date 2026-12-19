package dev.baqueano.app.ui.home

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class HomeContentTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun `shows the app name`() {
        composeRule.setContent { HomeContent() }

        composeRule.onNodeWithText("Baqueano").assertIsDisplayed()
    }
}
