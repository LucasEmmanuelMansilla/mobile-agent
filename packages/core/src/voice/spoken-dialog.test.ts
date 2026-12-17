import { describe, expect, it } from 'vitest';

import type { ListenPort, SpeechPort, Utterance } from '../ports/types';
import { SpokenDialog } from './spoken-dialog';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const flush = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

function setup(heard: string | null | Error = 'sí') {
  const events: string[] = [];
  const said: Utterance[] = [];
  let speaking = deferred<undefined>();
  const speech: SpeechPort = {
    speak: (utterance) => {
      said.push(utterance);
      events.push(`speak:${utterance.text}`);
      speaking = deferred<undefined>();
      return speaking.promise;
    },
    stop: () => {
      events.push('stop');
      speaking.resolve(undefined);
    },
  };
  const listener: ListenPort = {
    listen: () => {
      events.push('listen');
      return heard instanceof Error ? Promise.reject(heard) : Promise.resolve(heard);
    },
    cancel: () => {
      events.push('cancelListen');
    },
  };
  return {
    dialog: new SpokenDialog({ speech, listener }),
    events,
    said,
    heard: () => speaking.resolve(undefined),
  };
}

describe('SpokenDialog', () => {
  it('says the question first, urgently, and listens only once it has been heard', async () => {
    const t = setup('mandale a Juan');
    const answer = t.dialog.ask('¿Qué hago?');
    await flush();
    expect(t.events).toEqual(['speak:¿Qué hago?']);
    expect(t.said[0]).toMatchObject({ priority: 'high', interrupt: true });
    t.heard();
    expect(await answer).toBe('mandale a Juan');
    expect(t.events).toEqual(['speak:¿Qué hago?', 'listen']);
  });

  it('cancelled while asking, it stops talking and never opens the microphone', async () => {
    const t = setup();
    const answer = t.dialog.ask('¿Qué hago?');
    t.dialog.cancel();
    expect(await answer).toBeNull();
    expect(t.events).not.toContain('listen');
    expect(t.events).toContain('cancelListen');
  });

  it('lets callers know when the microphone is unavailable', async () => {
    const t = setup(new Error('E_NO_MIC_PERMISSION'));
    const answer = t.dialog.ask('¿Qué hago?');
    t.heard();
    await expect(answer).rejects.toThrow('E_NO_MIC_PERMISSION');
  });
});
