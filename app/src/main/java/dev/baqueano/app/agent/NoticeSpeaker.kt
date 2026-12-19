package dev.baqueano.app.agent

/** Something Baqueano tells the person on its own, without a conversation. */
enum class Notice {
    CONVERSATION_UNAVAILABLE,
}

/**
 * Says notices out loud. Speech may fail, so every notice must also be shown in writing.
 * Call it from the main thread.
 */
interface NoticeSpeaker {
    /** Says [notice], replacing whatever is being said. */
    fun speak(notice: Notice)

    /** Goes quiet and forgets any notice still waiting to be said. */
    fun stop()
}
