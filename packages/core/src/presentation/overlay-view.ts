import type { AgentState, Phase } from '../engine/types';

/** What the on-screen overlay shows for a given agent state (UI-agnostic). */
export type OverlayView = {
  phase: Phase;
  /** The model's short reasoning for the action about to happen. */
  thought?: string;
  /** Node index to highlight: only when something is about to be touched. */
  targetIndex?: number;
  /** Final summary (done) or failure reason (failed). */
  detail?: string;
  step: number;
  maxSteps: number;
};

export function overlayViewOf(state: AgentState, maxSteps: number): OverlayView {
  const view: OverlayView = {
    phase: state.phase,
    step: 'steps' in state ? state.steps : 0,
    maxSteps,
  };

  if (state.phase === 'acting' || state.phase === 'awaitingConfirmation') {
    const { thought, action } = state.decision;
    if (thought) view.thought = thought;
    if ('target' in action && action.target) view.targetIndex = action.target.index;
  }
  if (state.phase === 'done') view.detail = state.summary;
  if (state.phase === 'failed') view.detail = state.reason;
  return view;
}
