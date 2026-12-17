import { Assistant } from '@baqueano/core';

import { onInvoked } from '../../modules/agent-os';
import { type AgentRun, startAgentRun } from './agent-run';
import { nativeDialog } from './native-confirmation';
import { nativeSpeech } from './native-speech';

let current: AgentRun | undefined;

/** The one assistant of the app: invoked from anywhere with the accessibility button. */
export const assistant = new Assistant({
  dialog: nativeDialog,
  speech: nativeSpeech,
  run: (goal) => {
    const run = startAgentRun(goal);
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
