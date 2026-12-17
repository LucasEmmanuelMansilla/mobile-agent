import { describe, expect, it } from 'vitest';

import type { AudioPlayerPort, SpeechAudio, SpeechPort, Utterance } from '../ports/types';
import { NeuralVoice } from './neural-voice';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets chained promises settle. */
const flush = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

const audioOf = (text: string): SpeechAudio => ({ audio: `b64:${text}`, mediaType: 'audio/wav' });
const line = (text: string, interrupt = false): Utterance => ({
  text,
  priority: 'high',
  interrupt,
});

function setup() {
  const synthesized: string[] = [];
  const syntheses = new Map<string, ReturnType<typeof deferred<SpeechAudio>>>();
  const played: string[] = [];
  const playing: ReturnType<typeof deferred<undefined>>[] = [];
  const fallbackSaid: string[] = [];
  let stops = 0;
  let fallbackStops = 0;
  const timeout = deferred<undefined>();

  const player: AudioPlayerPort = {
    play: (audio) => {
      played.push(audio.audio);
      const done = deferred<undefined>();
      playing.push(done);
      return done.promise;
    },
    stop: () => {
      stops += 1;
      playing.forEach((p) => p.resolve(undefined));
    },
  };
  const fallback: SpeechPort = {
    speak: (utterance) => {
      fallbackSaid.push(utterance.text);
      return Promise.resolve();
    },
    stop: () => {
      fallbackStops += 1;
    },
  };
  const voice = new NeuralVoice({
    synthesize: (text) => {
      synthesized.push(text);
      const pending = deferred<SpeechAudio>();
      syntheses.set(text, pending);
      return pending.promise;
    },
    player,
    fallback,
    clock: { sleep: () => timeout.promise },
  });
  return {
    voice,
    synthesized,
    played,
    fallbackSaid,
    stops: () => stops,
    fallbackStops: () => fallbackStops,
    ready: (text: string) => syntheses.get(text)?.resolve(audioOf(text)),
    broken: (text: string) => syntheses.get(text)?.reject(new Error('proxy down')),
    finishPlaying: () => playing.shift()?.resolve(undefined),
    timeOut: () => timeout.resolve(undefined),
  };
}

describe('NeuralVoice', () => {
  it('says a line with the neural voice and resolves once it has been heard', async () => {
    const t = setup();
    let heard = false;
    const said = t.voice.speak(line('Listo, ya abrí WhatsApp.')).then(() => {
      heard = true;
    });
    t.ready('Listo, ya abrí WhatsApp.');
    await flush();
    expect(t.played).toEqual(['b64:Listo, ya abrí WhatsApp.']);
    expect(heard).toBe(false);
    t.finishPlaying();
    await said;
    expect(heard).toBe(true);
  });

  it('says lines in order, preparing the next one while the first is playing', async () => {
    const t = setup();
    void t.voice.speak(line('Dale.'));
    void t.voice.speak(line('Listo.'));
    expect(t.synthesized).toEqual(['Dale.', 'Listo.']);
    t.ready('Listo.');
    t.ready('Dale.');
    await flush();
    expect(t.played).toEqual(['b64:Dale.']);
    t.finishPlaying();
    await flush();
    expect(t.played).toEqual(['b64:Dale.', 'b64:Listo.']);
  });

  it('keeps what it already said: the same line is synthesized once', async () => {
    const t = setup();
    void t.voice.speak(line('Dale.'));
    t.ready('Dale.');
    await flush();
    t.finishPlaying();
    void t.voice.speak(line('Dale.'));
    await flush();
    expect(t.synthesized).toEqual(['Dale.']);
    expect(t.played).toEqual(['b64:Dale.', 'b64:Dale.']);
  });

  it('prepares fixed phrases ahead, so they sound at once', async () => {
    const t = setup();
    t.voice.prewarm(['¿Qué hago?', 'Dale.']);
    expect(t.synthesized).toEqual(['¿Qué hago?', 'Dale.']);
    t.ready('¿Qué hago?');
    await flush();
    void t.voice.speak(line('¿Qué hago?'));
    await flush();
    expect(t.played).toEqual(['b64:¿Qué hago?']);
    expect(t.synthesized).toHaveLength(2);
  });

  it('falls back to the system voice when the neural voice fails', async () => {
    const t = setup();
    const said = t.voice.speak(line('No tengo conexión.'));
    t.broken('No tengo conexión.');
    await said;
    expect(t.fallbackSaid).toEqual(['No tengo conexión.']);
    expect(t.played).toEqual([]);
  });

  it('falls back when the neural voice takes too long, never staying silent', async () => {
    const t = setup();
    const said = t.voice.speak(line('Listo.'));
    t.timeOut();
    await said;
    expect(t.fallbackSaid).toEqual(['Listo.']);
  });

  it('a failed line is tried again next time instead of being remembered', async () => {
    const t = setup();
    const first = t.voice.speak(line('Listo.'));
    t.broken('Listo.');
    await first;
    void t.voice.speak(line('Listo.'));
    expect(t.synthesized).toEqual(['Listo.', 'Listo.']);
  });

  it('an urgent line cuts what is playing and drops what was waiting', async () => {
    const t = setup();
    const first = t.voice.speak(line('Sigo, ya casi.'));
    void t.voice.speak(line('Esto ya no se dice.'));
    t.ready('Sigo, ya casi.');
    await flush();
    void t.voice.speak(line('Frené.', true));
    await first;
    t.ready('Esto ya no se dice.');
    t.ready('Frené.');
    await flush();
    expect(t.stops()).toBe(1);
    expect(t.played).toEqual(['b64:Sigo, ya casi.', 'b64:Frené.']);
  });

  it('stop silences everything, the fallback included', async () => {
    const t = setup();
    const said = t.voice.speak(line('Dale.'));
    t.voice.stop();
    t.ready('Dale.');
    await said;
    expect(t.played).toEqual([]);
    expect(t.stops()).toBe(1);
    expect(t.fallbackStops()).toBe(1);
  });

  it('says nothing for a blank line', async () => {
    const t = setup();
    await t.voice.speak(line('   '));
    expect(t.synthesized).toEqual([]);
  });
});
