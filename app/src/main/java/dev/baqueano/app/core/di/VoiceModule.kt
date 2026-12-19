package dev.baqueano.app.core.di

import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dev.baqueano.app.agent.NoticeSpeaker
import dev.baqueano.app.voice.SystemNoticeSpeaker

@Module
@InstallIn(SingletonComponent::class)
interface VoiceModule {

    @Binds
    fun bindNoticeSpeaker(speaker: SystemNoticeSpeaker): NoticeSpeaker
}
