import { interpretAnswer } from '../confirmation/answer';
import type { AgentState } from '../engine/types';
import type { DialogPort, SpeechPort } from '../ports/types';
import { closingLine } from '../presentation/narration';

export type AssistantState = 'idle' | 'listening' | 'running';

export type AssistantPorts = {
  dialog: DialogPort;
  speech: SpeechPort;
  /** Runs the agent on `goal` until it ends (done, failed or aborted). */
  run: (goal: string) => Promise<AgentState>;
  /** Stops the run in progress (kill switch). */
  stop: () => void;
};

const say = (speech: SpeechPort, text: string, interrupt = false) => {
  void speech.speak({ text, priority: 'high', interrupt });
};

const WHAT_TO_DO = '¿Qué hago?';
/** Asked after each result; varied so the conversation does not sound canned. */
export const FOLLOW_UPS = ['¿Necesitás algo más?', '¿Algo más?', '¿Te ayudo con otra cosa?'];
export const FAREWELL = 'Dale, cualquier cosa me llamás.';
/** A conversation never goes on forever without the owner invoking Baqueano again. */
const MAX_TURNS = 10;

const wordsIn = (text: string) => text.trim().split(/\s+/).length;

/** "nada", "cancelá", "mejor no": a short negative answer to "¿Qué hago?" means never mind. */
function isNeverMind(order: string): boolean {
  return wordsIn(order) <= 3 && interpretAnswer(order) === 'no';
}

/** "no", "nada", "gracias", "no, eso es todo": the owner needs nothing else. */
function isDone(answer: string): boolean {
  return (
    wordsIn(answer) <= 5 &&
    (interpretAnswer(answer) === 'no' ||
      /^(no|nada|gracias|chau|eso es todo|ninguna)\b/i.test(answer.trim()))
  );
}

/** "sí" with nothing else: they want something, but have not said what yet. */
const isBareYes = (answer: string) => wordsIn(answer) <= 2 && interpretAnswer(answer) === 'yes';

/**
 * One button, the whole phone: the owner invokes Baqueano (accessibility button or shortcut)
 * and talks. Idle: asks "¿Qué hago?", listens and runs the order, then answers like a person
 * ("Listo, ya abrí WhatsApp. ¿Necesitás algo más?") and listens again: another order keeps the
 * conversation going, "no" or silence ends it. Listening: stops listening. Running: stops the
 * run, so the same gesture is a hands-free STOP. Never throws.
 */
export class Assistant {
  readonly #ports: AssistantPorts;
  #state: AssistantState = 'idle';
  /** Increments on every session change, so a cancelled listen can tell it is stale. */
  #session = 0;
  #followUps = 0;

  constructor(ports: AssistantPorts) {
    this.#ports = ports;
  }

  get state(): AssistantState {
    return this.#state;
  }

  async invoke(): Promise<void> {
    if (this.#state === 'running') return this.#ports.stop();
    if (this.#state === 'listening') {
      this.#session += 1;
      this.#state = 'idle';
      return this.#ports.dialog.cancel();
    }
    await this.#listenAndRun();
  }

  async #listenAndRun(): Promise<void> {
    const { dialog, speech } = this.#ports;
    const session = ++this.#session;
    const end = (text: string, interrupt = false) => {
      this.#state = 'idle';
      say(speech, text, interrupt);
    };

    let question = WHAT_TO_DO;
    let firstTurn = true;
    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      this.#state = 'listening';
      let heard: string | null;
      try {
        heard = await dialog.ask(question);
      } catch {
        return end(
          'No puedo escucharte: necesito el permiso del micrófono. Abrí Baqueano para darlo.',
        );
      }
      if (session !== this.#session) return; // cancelled while listening

      const order = heard?.trim() ?? '';
      if (order === '') return end(firstTurn ? 'No te escuché.' : FAREWELL);
      if (firstTurn && isNeverMind(order)) return end('Listo, no hago nada.');
      if (!firstTurn && isDone(order)) return end(FAREWELL);
      if (!firstTurn && isBareYes(order)) {
        question = WHAT_TO_DO;
        continue;
      }

      this.#state = 'running';
      let final: AgentState;
      try {
        final = await this.#ports.run(order);
      } catch {
        return end('Algo salió mal. Probá de nuevo.');
      }
      if (session !== this.#session) return;
      if (final.phase === 'aborted') return end('Frené.', true);

      const followUp = FOLLOW_UPS[this.#followUps++ % FOLLOW_UPS.length] ?? FOLLOW_UPS[0];
      question = `${closingLine(final) ?? 'Listo.'} ${followUp}`;
      firstTurn = false;
    }
    end(FAREWELL);
  }
}
