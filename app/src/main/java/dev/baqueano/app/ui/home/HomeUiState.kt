package dev.baqueano.app.ui.home

import dev.baqueano.app.agent.AssistantStatus
import dev.baqueano.app.agent.Notice

data class HomeUiState(
    val status: AssistantStatus,
    val notice: Notice? = null,
)
