import { AgentRuntime, type AgentState, narrate } from '@baqueano/core';

import { engageHardStop, releaseHardStop } from '../../modules/agent-os';
import { nativeConfirmSheet, voiceConfirmation } from './native-confirmation';
import { nativeActuation, nativeClock, nativePerception } from './native-ports';
import { nativeDialog, nativeSpeech } from './native-speech';
import { bindOverlayStop, overlayTransitions } from './overlay-bridge';
import { llmReasoner } from './proxy';

/** Orders run so far: varies the acknowledgement ("Dale.", "Ya va."…) between them. */
let orders = 0;

export type AgentRun = {
  /** Resolves with the final state (done, failed or aborted). Never rejects. */
  done: Promise<AgentState>;
  /** Kill switch: native actions refused at once, voice and questions cut, run aborted. */
  stop: () => void;
};

export type AgentRunOptions = {
  /** Every transition, for dev tools and traces. */
  onTransition?: (state: AgentState) => void;
  /** Each confirmation answer. */
  onConfirmation?: (confirmed: boolean, thought: string) => void;
};

/**
 * Composition root of one run of the agent on the real phone: native perception and actuation,
 * the LLM reasoner through the proxy, spoken confirmation with the big sheet, narration and the
 * overlay with its STOP button.
 */
export function startAgentRun(goal: string, options: AgentRunOptions = {}): AgentRun {
  releaseHardStop();
  const mirror = overlayTransitions();
  const speak = narrate(nativeSpeech, orders++);
  const runtime = new AgentRuntime(
    {
      perception: nativePerception,
      actuation: nativeActuation,
      reasoner: llmReasoner,
      confirmation: {
        confirm: async (decision, reasons, snapshot) => {
          const yes = await voiceConfirmation.confirm(decision, reasons, snapshot);
          options.onConfirmation?.(yes, decision.thought);
          return yes;
        },
      },
      clock: nativeClock,
      // askUser: the same spoken question and answer as confirmations.
      dialog: nativeDialog,
    },
    {
      settleMs: 1200,
      onTransition: (state: AgentState) => {
        mirror(state);
        speak(state);
        options.onTransition?.(state);
      },
    },
  );
  const unbindStop = bindOverlayStop(runtime);
  const done = runtime.run(goal).finally(unbindStop);

  return {
    done,
    stop: () => {
      engageHardStop();
      nativeSpeech.stop();
      nativeDialog.cancel();
      nativeConfirmSheet.hide();
      runtime.kill();
    },
  };
}
