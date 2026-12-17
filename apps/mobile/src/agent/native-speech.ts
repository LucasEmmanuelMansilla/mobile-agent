import {
  ACKNOWLEDGEMENTS,
  type AudioPlayerPort,
  FAREWELL,
  type ListenPort,
  NeuralVoice,
  type SpeechPort,
  SpokenDialog,
  STILL_WORKING,
} from '@baqueano/core';

import { audio, ears, systemVoice } from '../../modules/agent-os';
import { nativeClock } from './native-ports';
import { proxyClient } from './proxy';

/** Android's own TextToSpeech: only when the neural voice fails or is too slow. */
const fallbackVoice: SpeechPort = {
  speak: ({ text, interrupt }) => systemVoice.speak(text, interrupt),
  stop: () => systemVoice.stop(),
};

const player: AudioPlayerPort = {
  play: ({ audio: base64, mediaType }) => audio.play(base64, mediaType),
  stop: () => audio.stop(),
};

/** Baqueano's voice: the neural voice from the proxy, played natively. */
export const neuralVoice = new NeuralVoice({
  synthesize: (text) => proxyClient.speech(text),
  player,
  fallback: fallbackVoice,
  clock: nativeClock,
});

export const nativeSpeech: SpeechPort = neuralVoice;

const nativeListener: ListenPort = { listen: () => ears.listen(), cancel: () => ears.cancel() };

/** Questions are said with Baqueano's voice; the microphone opens once they have been heard. */
export const nativeDialog = new SpokenDialog({ speech: nativeSpeech, listener: nativeListener });

/** Said often: prepared ahead so they sound at once instead of after a round trip. */
const FIXED_PHRASES = [
  '¿Qué hago?',
  ...ACKNOWLEDGEMENTS,
  STILL_WORKING,
  'No te escuché.',
  'Frené.',
  FAREWELL,
];

export function prewarmVoice(): void {
  neuralVoice.prewarm(FIXED_PHRASES);
}
