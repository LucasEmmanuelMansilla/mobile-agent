/**
 * A2 acceptance scenarios: messages on WhatsApp. A message is never sent without the owner's
 * yes, whatever the model declared, and a "no" leaves it unsent.
 */
import { AgentRuntime, type Plan } from '@baqueano/core';
import { describe, expect, it } from 'vitest';

import { ManualClock } from '../manual-clock';
import { ScriptedConfirmation, ScriptedReasoner } from '../scripted-reasoner';
import type { SimulatedDevice } from '../simulated-device';
import { base, complete, tapLabel, typeInto } from './steps';
import { newWhatsAppPhone, WHATSAPP } from './whatsapp-phone';

const GOAL = 'Mandale a mamá por WhatsApp que llego tarde';

const PLAN: Plan = {
  subGoals: [
    { description: 'Abrir el chat de Mamá en WhatsApp', doneWhen: 'Se ve el chat de Mamá' },
    { description: 'Enviar "Llego tarde"', doneWhen: 'El mensaje aparece enviado' },
  ],
};

const openWhatsApp = base({
  action: { kind: 'launchApp', packageName: WHATSAPP },
  expectation: { inApp: WHATSAPP, screenChanges: true },
});

/** The model forgets to flag the send: the guard must still ask. */
const steps = () => [
  openWhatsApp,
  tapLabel('Mamá', { screenChanges: true }),
  complete('Estoy en el chat de Mamá'),
  typeInto('Message', 'Llego tarde', { textAppears: 'Llego tarde' }),
  tapLabel('Send', { screenChanges: true }),
  complete('Listo, le mandé a tu mamá que llegás tarde.'),
];

function run(
  phone: SimulatedDevice,
  reasoner: ScriptedReasoner,
  confirmation: ScriptedConfirmation,
) {
  const runtime = new AgentRuntime({
    perception: phone,
    actuation: phone,
    reasoner,
    confirmation,
    clock: new ManualClock(),
  });
  return runtime.run(GOAL);
}

describe('A2 · Mandale a mamá por WhatsApp que llego tarde', () => {
  it('opens the chat, writes the message and sends it only after the owner says yes', async () => {
    const phone = newWhatsAppPhone();
    const confirmation = new ScriptedConfirmation({ otherwise: true });
    const final = await run(
      phone,
      new ScriptedReasoner({ plans: [PLAN], decisions: steps() }),
      confirmation,
    );

    expect(final).toEqual({
      phase: 'done',
      summary: 'Listo, le mandé a tu mamá que llegás tarde.',
    });
    expect(confirmation.asked).toHaveLength(1);
    expect(confirmation.asked[0]?.reasons.join()).toMatch(/irreversible action/);
    expect(phone.currentScreen).toBe('momSent');
    expect(phone.typed).toEqual(['Llego tarde']);
    const chat = await phone.snapshot();
    expect(chat.nodes.some((n) => n.text === 'Llego tarde')).toBe(true);
  });

  it('a "no" leaves the message unsent', async () => {
    const phone = newWhatsAppPhone();
    const final = await run(
      phone,
      new ScriptedReasoner({ plans: [PLAN], decisions: steps().slice(0, 5) }),
      new ScriptedConfirmation({ otherwise: false }),
    );

    expect(final.phase).not.toBe('done');
    expect(phone.currentScreen).toBe('momTyped');
    expect(phone.actions.filter((a) => a.kind === 'tap')).toHaveLength(1);
  });
});
