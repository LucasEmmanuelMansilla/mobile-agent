import type { AgentState } from '../engine/types';
import type { SpeechPort, Utterance } from '../ports/types';

/**
 * Baqueano talks like a person helping, not like a log: a short acknowledgement when it gets
 * the order, silence while it works, and the ending (result, failure or stop) is said by the
 * conversation (see `closingLine`), followed by "¿Necesitás algo más?".
 */

/** Short ways to say "on it"; varied from one order to the next. */
export const ACKNOWLEDGEMENTS = ['Dale.', 'Ya va.', 'Ahora lo hago.', 'Ahí va.'] as const;

/** Said once when a task is taking a while (about 15 seconds at this step). */
export const STILL_WORKING = 'Sigo, ya casi.';
const STILL_WORKING_AT_STEP = 4;

const say = (text: string, interrupt = false): Utterance => ({ text, priority: 'high', interrupt });

/** Internal failure reasons → what to tell the owner. The model's own reasons are Spanish. */
const FAILURES: [RegExp, string][] = [
  [/^Owner said no/, 'No lo hice porque me dijiste que no.'],
  [/^Replan budget exceeded/, 'No pude terminar: lo intenté de varias formas y no funcionó.'],
  [/^Step budget exceeded/, 'Frené porque me estaba llevando demasiados pasos.'],
  [/^Proxy error: quota_exceeded/, 'Se terminó la cuota de hoy. Mañana puedo seguir.'],
  [
    /^Proxy error: rate_limited/,
    'Me pediste muchas cosas seguidas. Esperá un minuto y probá de nuevo.',
  ],
  [/^Proxy error: network_error/, 'No tengo conexión a internet.'],
  [/^Proxy error: (not_signed_in|unauthorized)/, 'Necesito que canjees una invitación en la app.'],
  [/^Proxy error:/, 'El servicio no respondió. Probá de nuevo en un rato.'],
  [/^Invalid (decision|plan) after/, 'Me confundí y no supe cómo seguir.'],
];

function explainFailure(reason: string): string {
  const known = FAILURES.find(([pattern]) => pattern.test(reason));
  return known ? known[1] : `No pude: ${reason}`;
}

/** What to say, if anything, when the agent moves from `previous` to `next`. Pure. */
export function narrationFor(
  previous: AgentState | undefined,
  next: AgentState,
  acknowledgement: string = ACKNOWLEDGEMENTS[0],
): Utterance | undefined {
  switch (next.phase) {
    case 'planning':
      return previous?.phase === 'planning' ? undefined : say(acknowledgement);
    case 'acting':
      return next.steps === STILL_WORKING_AT_STEP && previous?.phase !== 'acting'
        ? say(STILL_WORKING)
        : undefined;
    case 'paused':
      return say('En pausa.');
    case 'deciding': {
      // A `say` lands in the history: speak it the first time it shows up.
      const latest = next.history.at(-1);
      const before = previous && 'history' in previous ? previous.history.length : 0;
      if (latest?.action.kind !== 'say' || next.history.length <= before) return undefined;
      return say(latest.action.text);
    }
    default:
      return undefined;
  }
}

/** The last thing said about a run: the result, why it failed, or that it stopped. */
export function closingLine(state: AgentState): string | undefined {
  switch (state.phase) {
    case 'done':
      if (state.reply) return state.reply;
      return state.summary === 'Nothing to do'
        ? 'Ya estaba hecho, no tuve que tocar nada.'
        : state.summary;
    case 'failed':
      return explainFailure(state.reason);
    case 'aborted':
      return 'Frené.';
    default:
      return undefined;
  }
}

/**
 * Adapter for the runtime's `onTransition`: speaks every transition worth saying. `order`
 * picks the acknowledgement, so consecutive orders do not all start with the same word.
 */
export function narrate(speech: SpeechPort, order = 0): (state: AgentState) => void {
  const acknowledgement = ACKNOWLEDGEMENTS[order % ACKNOWLEDGEMENTS.length];
  let previous: AgentState | undefined;
  return (state) => {
    const utterance = narrationFor(previous, state, acknowledgement);
    previous = state;
    if (utterance) void speech.speak(utterance);
  };
}
