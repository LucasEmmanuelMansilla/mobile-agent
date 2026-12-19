package dev.baqueano.app.ui.home

import dev.baqueano.app.agent.AssistantStatus
import org.junit.Assert.assertEquals
import org.junit.Test

class HomeViewModelTest {

    @Test
    fun `starts unavailable because there is no conversation yet`() {
        val viewModel = HomeViewModel()

        assertEquals(HomeUiState(status = AssistantStatus.UNAVAILABLE), viewModel.uiState.value)
    }
}
