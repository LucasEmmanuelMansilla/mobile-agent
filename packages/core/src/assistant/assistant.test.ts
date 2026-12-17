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
      return Promise.resolve();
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
    said_: said,
    finishRun: (state: AgentState = { phase: 'done', summary: 'Listo, ya abrí WhatsApp.' }) =>
      pendingRun?.resolve(state),
  };
}

describe('Assistant', () => {
  it('asks what to do and runs the spoken order', async () => {
    const t = setup(['mandale a Juan que llego tarde', null]);
    const session = t.assistant.invoke();
    await tick();
    expect(t.assistant.state).toBe('running');
    t.finishRun();
    await session;

    expect(t.asked[0]).toBe('¿Qué hago?');
    expect(t.goals).toEqual(['mandale a Juan que llego tarde']);
    expect(t.assistant.state).toBe('idle');
  });

  it('answers like a person and offers to keep helping, then listens', async () => {
    const t = setup(['abrí WhatsApp', null]);
    const session = t.assistant.invoke();
    await tick();
    t.finishRun({ phase: 'done', summary: 'Listo, ya abrí WhatsApp.' });
    await session;
    expect(t.asked).toEqual(['¿Qué hago?', 'Listo, ya abrí WhatsApp. ¿Necesitás algo más?']);
  });

  it('keeps the conversation going: the answer to "¿algo más?" is the next order', async () => {
    const t = setup(['abrí WhatsApp', 'leeme el último mensaje', 'no, gracias']);
    const session = t.assistant.invoke();
    await tick();
    t.finishRun();
    await tick();
    await tick();
    t.finishRun({ phase: 'done', summary: 'x', reply: 'Juan te escribió: llego tarde.' });
    await session;

    expect(t.goals).toEqual(['abrí WhatsApp', 'leeme el último mensaje']);
    expect(t.asked[2]).toMatch(/^Juan te escribió: llego tarde\. ¿/);
    expect(t.said()).toEqual(['Dale, cualquier cosa me llamás.']);
    expect(t.assistant.state).toBe('idle');
  });

  it.each([['no'], ['nada'], ['gracias'], ['no, eso es todo'], [null]])(
    'says goodbye when the owner is done ("%s")',
    async (answer) => {
      const t = setup(['abrí WhatsApp', answer]);
      const session = t.assistant.invoke();
      await tick();
      t.finishRun();
      await session;
      expect(t.goals).toHaveLength(1);
      expect(t.said()).toEqual(['Dale, cualquier cosa me llamás.']);
      expect(t.assistant.state).toBe('idle');
    },
  );

  it('a bare "sí" to "¿algo más?" gets asked what to do', async () => {
    const t = setup(['abrí WhatsApp', 'sí', null]);
    const session = t.assistant.invoke();
    await tick();
    t.finishRun();
    await session;
    expect(t.asked[2]).toBe('¿Qué hago?');
    expect(t.goals).toHaveLength(1);
  });

  it('after a failure, explains it in plain words and offers to try something else', async () => {
    const t = setup(['abrí Spotify', null]);
    const session = t.assistant.invoke();
    await tick();
    t.finishRun({ phase: 'failed', reason: 'Proxy error: network_error: offline' });
    await session;
    expect(t.asked[1]).toMatch(/^No tengo conexión a internet\. ¿/);
  });

  it('varies the follow-up question from one turn to the next', async () => {
    const t = setup(['abrí WhatsApp', 'abrí YouTube', null]);
    const session = t.assistant.invoke();
    await tick();
    t.finishRun();
    await tick();
    await tick();
    t.finishRun();
    await session;
    const followUps = t.asked.slice(1).map((q) => q.replace('Listo, ya abrí WhatsApp. ', ''));
    expect(new Set(followUps).size).toBe(2);
  });

  it('says so when it heard nothing at first', async () => {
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
    const t = setup(['no te olvides de mandarle a Juan que llego tarde', null]);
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

  it('invoked while working, it stops the run, says so at once and stops listening', async () => {
    const t = setup(['abrí YouTube']);
    const session = t.assistant.invoke();
    await tick();
    expect(t.assistant.state).toBe('running');

    await t.assistant.invoke();
    await session;

    expect(t.stops()).toBe(1);
    expect(t.asked).toHaveLength(1);
    expect(t.said_).toEqual([{ text: 'Frené.', priority: 'high', interrupt: true }]);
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
          return Promise.resolve();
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
