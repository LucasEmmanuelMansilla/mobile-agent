import type { DialogPort, ListenPort, SpeechPort } from '../ports/types';

export type SpokenDialogPorts = { speech: SpeechPort; listener: ListenPort };

/**
 * A spoken question and its answer: the question is said with Baqueano's voice (cutting
 * anything else) and the microphone opens only after it has been heard, so the recognizer
 * never hears the agent itself.
 */
export class SpokenDialog implements DialogPort {
  readonly #speech: SpeechPort;
  readonly #listener: ListenPort;
  /** Bumped by every question and every cancel: a stale question never listens. */
  #current = 0;

  constructor(ports: SpokenDialogPorts) {
    this.#speech = ports.speech;
    this.#listener = ports.listener;
  }

  async ask(question: string): Promise<string | null> {
    const id = ++this.#current;
    await this.#speech.speak({ text: question, priority: 'high', interrupt: true });
    if (id !== this.#current) return null;
    return this.#listener.listen();
  }

  cancel(): void {
    this.#current += 1;
    this.#speech.stop();
    this.#listener.cancel();
  }
}
