import type { AgentState } from '../engine/types';

/** Reasons that are codes, safe to log whole. */
const CODE_REASON = /^Proxy error: [a-z_]+( \(\d+\))?$/;

/**
 * The part of a reason before ":" is a fixed kind (User rejected, TextNotFound…); what follows
 * may quote the screen, the message or the model's thought, so it never reaches a log.
 */
function reasonKind(reason: string): string {
  if (CODE_REASON.test(reason)) return reason;
  const colon = reason.indexOf(':');
  return colon > 0 ? reason.slice(0, colon) : '(model reason)';
}

/**
 * One line for the developer's log of a run, without personal data: phases, the kind of action
 * and its [n] index, and the kind of failure. Never thoughts, typed text or what the screen says.
 * Undefined for phases not worth a line.
 */
export function traceLine(state: AgentState): string | undefined {
  switch (state.phase) {
    case 'acting':
    case 'awaitingConfirmation': {
      const { action } = state.decision;
      const target = 'target' in action && action.target ? ` [${action.target.index}]` : '';
      return `${state.phase}: ${action.kind}${target}`;
    }
    case 'replanning':
    case 'failed':
      return `${state.phase}: ${reasonKind(state.reason)}`;
    case 'done':
    case 'aborted':
    case 'planning':
      return state.phase;
    default:
      return undefined;
  }
}
