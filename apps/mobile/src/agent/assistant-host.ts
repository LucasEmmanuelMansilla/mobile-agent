import { type AgentState, Assistant, traceLine } from '@baqueano/core';

import { onInvoked, setAssistantReady } from '../../modules/agent-os';
import { type AgentRun, startAgentRun } from './agent-run';
import { nativeDialog, nativeSpeech, prewarmVoice } from './native-speech';

let current: AgentRun | undefined;

/** Dev-only trace of assistant runs, without personal data (see traceLine). */
function trace(state: AgentState): void {
  if (!__DEV__) return;
  const line = traceLine(state);
  if (line) console.log(`[assistant] ${line}`);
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
 * in background, spike 02). Called by the app's layout, or by the headless task when a press
 * had to start JS (index.ts). Idempotent.
 */
export function startAssistantHost(): void {
  if (started) return;
  started = true;
  prewarmVoice();
  onInvoked(() => {
    void assistant.invoke();
  });
  // Only now: presses before this start JS again instead of going nowhere.
  setAssistantReady();
}
