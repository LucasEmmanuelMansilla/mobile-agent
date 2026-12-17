import { describe, expect, it } from 'vitest';

import type { Decision } from '../domain/types';
import type { ConfirmSheetPort, DialogPort } from '../ports/types';
import { snapshot } from '../testing/snapshot-builder';
import { VoiceConfirmation } from './voice-confirmation';

const decision: Decision = {
  thought: 'Activo el modo oscuro',
  action: { kind: 'tap', target: { index: 1 } },
  expectation: {},
  irreversible: true,
};
const screen = snapshot('com.android.settings', []);

/** Dialog that answers from a script; `null` is silence. */
function fakeDialog(...answers: (string | null)[]) {
  const asked: string[] = [];
  let cancelled = 0;
  const dialog: DialogPort = {
    ask: (question) => {
      asked.push(question);
      return Promise.resolve(answers.length > 0 ? (answers.shift() ?? null) : null);
    },
    cancel: () => {
      cancelled += 1;
    },
  };
  return { dialog, asked, cancelled: () => cancelled };
}

/** Sheet whose buttons the test presses (or never presses). */
function fakeSheet() {
  let press: ((answer: boolean) => void) | undefined;
  const shown: { question: string; app: string; detail?: string }[] = [];
  let hidden = 0;
  const sheet: ConfirmSheetPort = {
    show: (request) => {
      shown.push(request);
      return new Promise((resolve) => {
        press = resolve;
      });
    },
    hide: () => {
      hidden += 1;
    },
  };
  return { sheet, shown, hidden: () => hidden, press: (answer: boolean) => press?.(answer) };
}

const confirmer = (dialog: DialogPort, sheet: ConfirmSheetPort) => {
  const port = new VoiceConfirmation({ dialog, sheet });
  return { confirm: (d: Decision, reasons: string[]) => port.confirm(d, reasons, screen) };
};

describe('VoiceConfirmation', () => {
  it('asks out loud and on the sheet, and a spoken "sí" confirms', async () => {
    const { dialog, asked } = fakeDialog('sí, dale');
    const { sheet, shown, hidden } = fakeSheet();

    expect(await confirmer(dialog, sheet).confirm(decision, [])).toBe(true);
    expect(asked).toEqual(['¿Activo el modo oscuro?']);
    expect(shown).toEqual([{ question: '¿Activo el modo oscuro?', app: 'Ajustes' }]);
    expect(hidden()).toBe(1);
  });

  it('a spoken "no" rejects', async () => {
    const { dialog } = fakeDialog('no, mejor no');
    expect(await confirmer(dialog, fakeSheet().sheet).confirm(decision, [])).toBe(false);
  });

  it('asks once more when it did not understand, then takes the answer', async () => {
    const { dialog, asked } = fakeDialog('el perro', 'sí');
    expect(await confirmer(dialog, fakeSheet().sheet).confirm(decision, [])).toBe(true);
    expect(asked).toEqual(['¿Activo el modo oscuro?', 'No te entendí. ¿Activo el modo oscuro?']);
  });

  it('treats silence or a second unclear answer as no', async () => {
    const silent = fakeDialog(null, null);
    expect(await confirmer(silent.dialog, fakeSheet().sheet).confirm(decision, [])).toBe(false);
    expect(silent.asked).toHaveLength(2);

    const confused = fakeDialog('mmm', 'el perro');
    expect(await confirmer(confused.dialog, fakeSheet().sheet).confirm(decision, [])).toBe(false);
  });

  it('a press on the sheet wins over the voice and stops listening', async () => {
    let answerVoice: ((t: string | null) => void) | undefined;
    let cancelled = 0;
    const dialog: DialogPort = {
      ask: () =>
        new Promise((resolve) => {
          answerVoice = resolve;
        }),
      cancel: () => {
        cancelled += 1;
        answerVoice?.(null);
      },
    };
    const { sheet, press, hidden } = fakeSheet();

    const result = confirmer(dialog, sheet).confirm(decision, []);
    press(true);

    expect(await result).toBe(true);
    expect(cancelled).toBe(1);
    expect(hidden()).toBe(1);
  });

  it('a "No" press rejects even if the voice later hears "sí"', async () => {
    let answerVoice: ((t: string | null) => void) | undefined;
    const dialog: DialogPort = {
      ask: () =>
        new Promise((resolve) => {
          answerVoice = resolve;
        }),
      cancel: () => undefined,
    };
    const { sheet, press } = fakeSheet();

    const result = confirmer(dialog, sheet).confirm(decision, []);
    press(false);
    answerVoice?.('sí');

    expect(await result).toBe(false);
  });

  it('never throws: a broken microphone falls back to the buttons, a broken sheet to no', async () => {
    const dialog: DialogPort = {
      ask: () => Promise.reject(new Error('no mic permission')),
      cancel: () => undefined,
    };
    const { sheet, press } = fakeSheet();
    const result = confirmer(dialog, sheet).confirm(decision, []);
    press(true);
    expect(await result).toBe(true);

    const broken: ConfirmSheetPort = {
      show: () => Promise.reject(new Error('overlay gone')),
      hide: () => undefined,
    };
    const { dialog: silent } = fakeDialog(null, null);
    expect(await confirmer(silent, broken).confirm(decision, [])).toBe(false);
  });
});
