import { describe, expect, it } from 'vitest';

import type { AgentState } from '../engine/types';
import type { DialogPort, SpeechPort, Utterance } from '../ports/types';
import { Assistant } from './assistant';

/** A promise plus its resolver, to control when a port call completes. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

/** Lets the assistant's awaited ask() settle before the test goes on. */
const tick = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

function setup(heard: (string | null | Error)[] = []) {
  const asked: string[] = [];
  const said: Utterance[] = [];
  const goals: string[] = [];
  let stops = 0;
  let cancels = 0;
  let pendingAsk: ReturnType<typeof deferred<string | null>> | undefined;
  let pendingRun: ReturnType<typeof deferred<AgentState>> | undefined;

  const dialog: DialogPort = {
    ask: (question) => {
      asked.push(question);
      const next = heard.shift();
      if (next instanceof Error) return Promise.reject(next);
      if (next !== undefined) return Promise.resolve(next);
      pendingAsk = deferred<string | null>();
      return pendingAsk.promise;
    },
    cancel: () => {
      cancels += 1;
      pendingAsk?.resolve(null);
    },
  };
  const speech: SpeechPort = {
    speak: (utterance) => {
      said.push(utterance);
    },
    stop: () => undefined,
  };
  const assistant = new Assistant({
    dialog,
    speech,
    run: (goal) => {
      goals.push(goal);
      pendingRun = deferred<AgentState>();
      return pendingRun.promise;
    },
    stop: () => {
      stops += 1;
      pendingRun?.resolve({ phase: 'aborted' });
    },
  });
  return {
    assistant,
    asked,
    said: () => said.map((u) => u.text),
    goals,
    stops: () => stops,
    cancels: () => cancels,
    finishRun: () => pendingRun?.resolve({ phase: 'done', summary: 'ok' }),
  };
}

describe('Assistant', () => {
  it('asks what to do and runs the spoken order', async () => {
    const t = setup(['mandale a Juan que llego tarde']);
    const session = t.assistant.invoke();
    await tick();
    expect(t.assistant.state).toBe('running');
    t.finishRun();
    await session;

    expect(t.asked).toEqual(['¿Qué hago?']);
    expect(t.goals).toEqual(['mandale a Juan que llego tarde']);
    expect(t.assistant.state).toBe('idle');
  });

  it('says so when it heard nothing', async () => {
    const t = setup([null]);
    await t.assistant.invoke();
    expect(t.said()).toEqual(['No te escuché.']);
    expect(t.goals).toEqual([]);
    expect(t.assistant.state).toBe('idle');
  });

  it('does nothing when the order is to cancel', async () => {
    const t = setup(['nada, cancelá']);
    await t.assistant.invoke();
    expect(t.said()).toEqual(['Listo, no hago nada.']);
    expect(t.goals).toEqual([]);
  });

  it('a long order that contains "no" is still an order', async () => {
    const t = setup(['no te olvides de mandarle a Juan que llego tarde']);
    const session = t.assistant.invoke();
    await tick();
    t.finishRun();
    await session;
    expect(t.goals).toHaveLength(1);
  });

  it('explains how to fix it when the microphone is unavailable', async () => {
    const t = setup([new Error('E_NO_MIC_PERMISSION')]);
    await t.assistant.invoke();
    expect(t.said()).toEqual([
      'No puedo escucharte: necesito el permiso del micrófono. Abrí Baqueano para darlo.',
    ]);
    expect(t.assistant.state).toBe('idle');
  });

  it('invoked while working, it stops the run (a hands-free STOP)', async () => {
    const t = setup(['abrí YouTube']);
    const session = t.assistant.invoke();
    await tick();
    expect(t.assistant.state).toBe('running');

    await t.assistant.invoke();
    await session;

    expect(t.stops()).toBe(1);
    expect(t.asked).toHaveLength(1);
    expect(t.assistant.state).toBe('idle');
  });

  it('invoked while listening, it stops listening without saying anything else', async () => {
    const t = setup();
    const session = t.assistant.invoke();
    expect(t.assistant.state).toBe('listening');

    await t.assistant.invoke();
    await session;

    expect(t.cancels()).toBe(1);
    expect(t.said()).toEqual([]);
    expect(t.goals).toEqual([]);
    expect(t.assistant.state).toBe('idle');
  });

  it('says something went wrong if the run itself throws', async () => {
    const spoken: string[] = [];
    const assistant = new Assistant({
      dialog: { ask: () => Promise.resolve('abrí YouTube'), cancel: () => undefined },
      speech: {
        speak: (utterance) => {
          spoken.push(utterance.text);
        },
        stop: () => undefined,
      },
      run: () => Promise.reject(new Error('boom')),
      stop: () => undefined,
    });
    await assistant.invoke();
    expect(spoken).toEqual(['Algo salió mal. Probá de nuevo.']);
    expect(assistant.state).toBe('idle');
  });
});
