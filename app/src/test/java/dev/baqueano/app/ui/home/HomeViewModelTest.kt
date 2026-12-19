package dev.baqueano.app.ui.home

import dev.baqueano.app.agent.AssistantStatus
import dev.baqueano.app.agent.Notice
import dev.baqueano.app.agent.NoticeSpeaker
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HomeViewModelTest {

    private val speaker = FakeNoticeSpeaker()
    private val viewModel = HomeViewModel(speaker)

    @Test
    fun `starts unavailable, silent, and without a notice`() {
        assertEquals(AssistantStatus.UNAVAILABLE, viewModel.uiState.value.status)
        assertNull(viewModel.uiState.value.notice)
        assertEquals(emptyList<Notice>(), speaker.spoken)
    }

    @Test
    fun `asking to talk shows and says that it cannot`() {
        viewModel.onTalkClick()

        assertEquals(Notice.CONVERSATION_UNAVAILABLE, viewModel.uiState.value.notice)
        assertEquals(listOf(Notice.CONVERSATION_UNAVAILABLE), speaker.spoken)
    }

    @Test
    fun `hiding the screen silences the voice and keeps the written notice`() {
        viewModel.onTalkClick()

        viewModel.onScreenHidden()

        assertEquals(1, speaker.stops)
        assertEquals(Notice.CONVERSATION_UNAVAILABLE, viewModel.uiState.value.notice)
    }

    private class FakeNoticeSpeaker : NoticeSpeaker {
        val spoken = mutableListOf<Notice>()
        var stops = 0

        override fun speak(notice: Notice) {
            spoken += notice
        }

        override fun stop() {
            stops++
        }
    }
}
