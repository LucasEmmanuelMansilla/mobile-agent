import { interpretAnswer } from '../confirmation/answer';
import type { AgentState } from '../engine/types';
import type { DialogPort, SpeechPort } from '../ports/types';

export type AssistantState = 'idle' | 'listening' | 'running';

export type AssistantPorts = {
  dialog: DialogPort;
  speech: SpeechPort;
  /** Runs the agent on `goal` until it ends (done, failed or aborted). */
  run: (goal: string) => Promise<AgentState>;
  /** Stops the run in progress (kill switch). */
  stop: () => void;
};

const say = (speech: SpeechPort, text: string) =>
  speech.speak({ text, priority: 'high', interrupt: false });

/** "nada", "cancelá", "mejor no": a short negative answer to "¿Qué hago?" means never mind. */
function isNeverMind(order: string): boolean {
  return order.trim().split(/\s+/).length <= 3 && interpretAnswer(order) === 'no';
}

/**
 * One button, the whole phone: the owner invokes Baqueano (accessibility button or shortcut)
 * and talks. Idle: asks "¿Qué hago?", listens and runs the order. Listening: stops listening.
 * Running: stops the run, so the same gesture is a hands-free STOP. Never throws.
 */
export class Assistant {
  readonly #ports: AssistantPorts;
  #state: AssistantState = 'idle';
  /** Increments on every session change, so a cancelled listen can tell it is stale. */
  #session = 0;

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
    this.#state = 'listening';

    let order: string | null;
    try {
      order = await dialog.ask('¿Qué hago?');
    } catch {
      this.#state = 'idle';
      return say(
        speech,
        'No puedo escucharte: necesito el permiso del micrófono. Abrí Baqueano para darlo.',
      );
    }
    if (session !== this.#session) return; // cancelled while listening

    if (!order?.trim()) {
      this.#state = 'idle';
      return say(speech, 'No te escuché.');
    }
    if (isNeverMind(order)) {
      this.#state = 'idle';
      return say(speech, 'Listo, no hago nada.');
    }

    this.#state = 'running';
    try {
      await this.#ports.run(order.trim());
    } catch {
      say(speech, 'Algo salió mal. Probá de nuevo.');
    } finally {
      if (session === this.#session) this.#state = 'idle';
    }
  }
}
