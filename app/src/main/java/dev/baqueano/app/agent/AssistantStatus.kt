package dev.baqueano.app.agent

/** What the assistant can do right now. It must never promise more than the app does. */
enum class AssistantStatus {
    /** There is no conversation to open yet. */
    UNAVAILABLE,
}
