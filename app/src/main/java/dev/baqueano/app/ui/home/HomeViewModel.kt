package dev.baqueano.app.ui.home

import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.baqueano.app.agent.AssistantStatus
import dev.baqueano.app.agent.Notice
import dev.baqueano.app.agent.NoticeSpeaker
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

@HiltViewModel
class HomeViewModel @Inject constructor(
    private val noticeSpeaker: NoticeSpeaker,
) : ViewModel() {

    private val _uiState = MutableStateFlow(HomeUiState(status = AssistantStatus.UNAVAILABLE))
    val uiState: StateFlow<HomeUiState> = _uiState.asStateFlow()

    fun onTalkClick() {
        val notice = Notice.CONVERSATION_UNAVAILABLE
        _uiState.update { it.copy(notice = notice) }
        noticeSpeaker.speak(notice)
    }

    fun onScreenHidden() = noticeSpeaker.stop()
}
