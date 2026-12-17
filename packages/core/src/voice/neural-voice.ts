import type {
  AudioPlayerPort,
  ClockPort,
  SpeechAudio,
  SpeechPort,
  Utterance,
} from '../ports/types';

export type NeuralVoicePorts = {
  /** Text → audio with the neural voice (the proxy's /v1/speech). */
  synthesize: (text: string) => Promise<SpeechAudio>;
  player: AudioPlayerPort;
  /** The system voice, used when the neural one fails or is too slow. */
  fallback: SpeechPort;
  clock: Pick<ClockPort, 'sleep'>;
  /** Longest wait for the neural voice before falling back. */
  timeoutMs?: number;
  /** How many synthesized lines to keep. */
  cacheSize?: number;
};

const DEFAULT_TIMEOUT_MS = 6_000;
const DEFAULT_CACHE_SIZE = 64;

/**
 * Baqueano's voice: lines are synthesized by the neural voice and played in order. The next
 * line is synthesized while the current one plays, lines already said are kept, and fixed
 * phrases can be prepared ahead. If the neural voice fails or takes too long, the system voice
 * says the line: Baqueano never stays silent. Never rejects.
 */
export class NeuralVoice implements SpeechPort {
  readonly #ports: NeuralVoicePorts;
  readonly #timeoutMs: number;
  readonly #cacheSize: number;
  readonly #cache = new Map<string, Promise<SpeechAudio>>();
  /** The line being said and those waiting behind it. */
  #queue: Promise<void> = Promise.resolve();
  /** Bumped on every cut: lines from an older generation are dropped. */
  #generation = 0;

  constructor(ports: NeuralVoicePorts) {
    this.#ports = ports;
    this.#timeoutMs = ports.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.#cacheSize = ports.cacheSize ?? DEFAULT_CACHE_SIZE;
  }

  speak(utterance: Utterance): Promise<void> {
    const text = utterance.text.trim();
    if (text === '') return Promise.resolve();
    if (utterance.interrupt) this.#cut();

    const generation = this.#generation;
    const audio = this.#audioFor(text);
    const turn = this.#queue.then(async () => {
      if (generation !== this.#generation) return;
      const ready = await this.#withinTimeout(audio);
      if (generation !== this.#generation) return;
      if (ready) {
        await this.#ports.player.play(ready);
      } else {
        await this.#ports.fallback.speak({ ...utterance, text, interrupt: false });
      }
    });
    const settled = turn.catch(() => undefined);
    this.#queue = settled;
    return settled;
  }

  stop(): void {
    this.#cut();
  }

  /** Synthesizes phrases ahead of time (e.g. "¿Qué hago?") so they sound at once. */
  prewarm(texts: readonly string[]): void {
    for (const text of texts) {
      if (text.trim() !== '') this.#audioFor(text.trim()).catch(() => undefined);
    }
  }

  #cut(): void {
    this.#generation += 1;
    this.#queue = Promise.resolve();
    this.#ports.player.stop();
    this.#ports.fallback.stop();
  }

  #audioFor(text: string): Promise<SpeechAudio> {
    const cached = this.#cache.get(text);
    if (cached) {
      // Most recently used goes last, so the oldest is the first to go.
      this.#cache.delete(text);
      this.#cache.set(text, cached);
      return cached;
    }
    const audio = this.#ports.synthesize(text);
    this.#cache.set(text, audio);
    audio.catch(() => {
      if (this.#cache.get(text) === audio) this.#cache.delete(text);
    });
    if (this.#cache.size > this.#cacheSize) {
      const oldest = this.#cache.keys().next().value;
      if (oldest !== undefined) this.#cache.delete(oldest);
    }
    return audio;
  }

  /** The audio, or null if it failed or did not arrive in time. */
  #withinTimeout(audio: Promise<SpeechAudio>): Promise<SpeechAudio | null> {
    return Promise.race([
      audio.catch(() => null),
      this.#ports.clock.sleep(this.#timeoutMs).then(() => null),
    ]);
  }
}
