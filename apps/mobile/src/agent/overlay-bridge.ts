import { type AgentRuntime, type AgentState, DEFAULT_POLICY, overlayViewOf } from '@baqueano/core';

import { nativeSleep, overlay } from '../../modules/agent-os';

const TERMINAL: ReadonlySet<AgentState['phase']> = new Set(['done', 'failed', 'aborted']);
const HIDE_AFTER_MS = 4000;

/** onTransition handler that mirrors the agent on the overlay and hides it after the run ends. */
export function overlayTransitions(maxSteps = DEFAULT_POLICY.maxSteps) {
  return (state: AgentState) => {
    overlay.update(overlayViewOf(state, maxSteps));
    if (TERMINAL.has(state.phase)) void nativeSleep(HIDE_AFTER_MS).then(overlay.hide);
  };
}

/** Wires the overlay STOP button to the runtime (the native hard stop is already engaged). */
export function bindOverlayStop(runtime: AgentRuntime) {
  const subscription = overlay.onStop(() => runtime.kill());
  return () => subscription.remove();
}
