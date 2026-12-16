import type { SpeechPort } from '@baqueano/core';

import { voice } from '../../modules/agent-os';

/** The agent's voice: native TextToSpeech in Rioplatense Spanish. */
export const nativeSpeech: SpeechPort = {
  speak: ({ text, interrupt }) => voice.speak(text, interrupt),
  stop: () => voice.stop(),
};
