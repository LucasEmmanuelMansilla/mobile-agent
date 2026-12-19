package dev.baqueano.app

import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.Voice
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.lifecycle.Lifecycle
import java.util.Locale
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowTextToSpeech

@RunWith(RobolectricTestRunner::class)
class MainActivityTest {

    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    @After
    fun tearDown() = ShadowTextToSpeech.reset()

    @Test
    fun `opens on the home screen`() {
        composeRule.onNodeWithText("La charla todavía no está disponible").assertIsDisplayed()
    }

    @Test
    fun `the talk button says in writing that it cannot talk yet`() {
        composeRule.onNodeWithContentDescription("Hablar con Baqueano").performScrollTo().performClick()

        composeRule.onNodeWithText("Todavía no puedo conversar").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun `leaving the app silences the voice`() {
        val spanish = Locale.forLanguageTag("es-US")
        ShadowTextToSpeech.addVoice(
            Voice("es", spanish, Voice.QUALITY_NORMAL, Voice.LATENCY_NORMAL, false, emptySet()),
        )
        composeRule.onNodeWithContentDescription("Hablar con Baqueano").performScrollTo().performClick()
        composeRule.waitForIdle()
        val engine = shadowOf(ShadowTextToSpeech.getLastTextToSpeechInstance())
        engine.onInitListener.onInit(TextToSpeech.SUCCESS)
        shadowOf(Looper.getMainLooper()).idle()
        assertFalse("It should be speaking", engine.isStopped)

        composeRule.activityRule.scenario.moveToState(Lifecycle.State.CREATED)

        assertTrue(engine.isStopped)
    }
}
