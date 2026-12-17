import { describe, expect, it } from 'vitest';

import type { Decision } from '../domain/types';
import { snapshot } from '../testing/snapshot-builder';
import { confirmationQuestion } from './question';

const decision = (thought: string, action: Decision['action']): Decision => ({
  thought,
  action,
  expectation: {},
  irreversible: true,
});

describe('confirmationQuestion', () => {
  it('turns the model own first-person sentence into the question', () => {
    const settings = snapshot('com.android.settings', []);
    const question = confirmationQuestion(
      decision('Activo el modo oscuro.', { kind: 'tap', target: { index: 1 } }),
      settings,
    );
    expect(question).toEqual({ question: '¿Activo el modo oscuro?', app: 'Ajustes' });
  });

  it('reads out the text it is about to send, and where', () => {
    const chat = snapshot('com.whatsapp', []);
    const question = confirmationQuestion(
      decision('Le mando el mensaje a Juan', {
        kind: 'type',
        target: { index: 4 },
        text: 'llego tarde',
        submit: true,
      }),
      chat,
    );
    expect(question).toEqual({
      question: '¿Le mando el mensaje a Juan? Va a decir: llego tarde',
      app: 'WhatsApp',
      detail: 'llego tarde',
    });
  });

  it('names apps it does not know by their package', () => {
    const other = snapshot('com.example.notes', []);
    const question = confirmationQuestion(
      decision('Borro la nota', { kind: 'tap', target: { index: 2 } }),
      other,
    );
    expect(question.app).toBe('com.example.notes');
  });

  it('falls back to a generic question when the model gave no thought', () => {
    const settings = snapshot('com.android.settings', []);
    expect(
      confirmationQuestion(decision('  ', { kind: 'tap', target: { index: 1 } }), settings)
        .question,
    ).toBe('¿Sigo con esta acción en Ajustes?');
  });
});
