import type { AgentState } from '../engine/types';
import type { SpeechPort, Utterance } from '../ports/types';

/**
 * How much the agent talks. minimal: acknowledgement, results and errors; normal: also what it
 * is about to do and changes of approach; detailed: reserved for more running commentary.
 */
export type NarrationLevel = 'minimal' | 'normal' | 'detailed';

const say = (text: string, priority: Utterance['priority'] = 'normal', interrupt = false) => ({
  text,
  priority,
  interrupt,
});

const chatty = (level: NarrationLevel) => level !== 'minimal';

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
  level: NarrationLevel,
): Utterance | undefined {
  switch (next.phase) {
    case 'planning':
      return previous?.phase === 'planning' ? undefined : say('Dale.');
    case 'acting': {
      const thought = next.decision.thought.trim();
      if (!chatty(level) || !thought || previous?.phase === 'acting') return undefined;
      return say(thought);
    }
    case 'replanning':
      // After a "no" the owner already knows; anything else is worth a short heads-up.
      if (!chatty(level) || next.reason.startsWith('User rejected')) return undefined;
      return say('No salió como esperaba. Pruebo de otra forma.');
    case 'paused':
      return say('En pausa.');
    case 'done':
      return say(next.reply ?? `Listo. ${next.summary}`, 'high');
    case 'deciding': {
      // A `say` lands in the history: speak it the first time it shows up.
      const latest = next.history.at(-1);
      const before = previous && 'history' in previous ? previous.history.length : 0;
      if (latest?.action.kind !== 'say' || next.history.length <= before) return undefined;
      return say(latest.action.text, 'high');
    }
    case 'failed':
      return say(explainFailure(next.reason), 'high');
    case 'aborted':
      return say('Frené.', 'high', true);
    default:
      return undefined;
  }
}

/** Adapter for the runtime's `onTransition`: speaks every transition worth saying. */
export function narrate(speech: SpeechPort, level: NarrationLevel): (state: AgentState) => void {
  let previous: AgentState | undefined;
  return (state) => {
    const utterance = narrationFor(previous, state, level);
    previous = state;
    if (utterance) speech.speak(utterance);
  };
}
