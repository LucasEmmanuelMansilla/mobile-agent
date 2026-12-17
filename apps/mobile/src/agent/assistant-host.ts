import { Assistant, type AgentState } from '@baqueano/core';

import { onInvoked } from '../../modules/agent-os';
import { type AgentRun, startAgentRun } from './agent-run';
import { nativeDialog } from './native-confirmation';
import { nativeSpeech } from './native-speech';

let current: AgentRun | undefined;

/**
 * Dev-only trace of assistant runs, without personal data: phases, action kinds with their
 * [n] index and failure reasons. Never the model's thoughts or what the screen says.
 */
function trace(state: AgentState): void {
  if (!__DEV__) return;
  if (state.phase === 'acting' || state.phase === 'awaitingConfirmation') {
    const { action } = state.decision;
    const target = 'target' in action && action.target ? ` [${action.target.index}]` : '';
    console.log(`[assistant] ${state.phase}: ${action.kind}${target}`);
  } else if (state.phase === 'replanning' || state.phase === 'failed') {
    console.log(`[assistant] ${state.phase}: ${state.reason}`);
  } else if (state.phase === 'done' || state.phase === 'aborted' || state.phase === 'planning') {
    console.log(`[assistant] ${state.phase}`);
  }
}

/** The one assistant of the app: invoked from anywhere with the accessibility button. */
export const assistant = new Assistant({
  dialog: nativeDialog,
  speech: nativeSpeech,
  run: (goal) => {
    const run = startAgentRun(goal, { onTransition: trace });
    current = run;
    return run.done.finally(() => {
      if (current === run) current = undefined;
    });
  },
  stop: () => current?.stop(),
});

let started = false;

/**
 * Listens for the accessibility button for as long as the JS runtime lives (it keeps running
 * in background, spike 02). Idempotent: call it once at startup.
 */
export function startAssistantHost(): void {
  if (started) return;
  started = true;
  onInvoked(() => {
    void assistant.invoke();
  });
}
