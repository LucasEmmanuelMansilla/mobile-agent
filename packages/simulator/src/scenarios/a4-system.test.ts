/**
 * A6 system tasks on a Pixel (English) and a Samsung (Spanish): the same scripted brain works
 * on both, because Android's intents land on each brand's own page and the switch is read from
 * the screen. Turning a connection off still needs the owner's yes.
 */
import { AgentRuntime, type Plan } from '@baqueano/core';
import { describe, expect, it } from 'vitest';

import { ManualClock } from '../manual-clock';
import {
  ScriptedConfirmation,
  type ScriptedDecision,
  ScriptedReasoner,
} from '../scripted-reasoner';
import type { SimulatedDevice } from '../simulated-device';
import { base, complete, tapLabel } from './steps';
import { type Brand, newSystemPhone } from './system-phone';

const ONE_STEP: Plan = { subGoals: [{ description: 'Hacerlo', doneWhen: 'Está hecho' }] };

function run(phone: SimulatedDevice, decisions: ScriptedDecision[], yes = true) {
  const confirmation = new ScriptedConfirmation({ otherwise: yes });
  const runtime = new AgentRuntime({
    perception: phone,
    actuation: phone,
    reasoner: new ScriptedReasoner({ plans: [ONE_STEP], decisions }),
    confirmation,
    clock: new ManualClock(),
  });
  return { final: runtime.run('Apagá el Wi-Fi'), confirmation };
}

const SWITCH_LABEL: Record<Brand, string> = { pixel: 'Wi‑Fi', samsung: 'Activado' };

describe.each(['pixel', 'samsung'] as const)('A6 · system tasks on a %s', (brand) => {
  it('turns Wi-Fi off from its settings page, only after the owner says yes', async () => {
    const phone = newSystemPhone({ brand });
    const { final, confirmation } = run(phone, [
      base({ action: { kind: 'openSettings', page: 'wifi' } }),
      tapLabel(SWITCH_LABEL[brand], { screenChanges: true }),
      complete('Listo, apagué el Wi-Fi.'),
    ]);
    expect(await final).toMatchObject({ phase: 'done' });
    expect(confirmation.asked).toHaveLength(1);
    expect(confirmation.asked[0]?.reasons.join()).toMatch(/toggles/);
    expect(phone.system.wifi).toBe(false);
  });

  it('a "no" leaves Wi-Fi on', async () => {
    const phone = newSystemPhone({ brand });
    const { final } = run(
      phone,
      [
        base({ action: { kind: 'openSettings', page: 'wifi' } }),
        tapLabel(SWITCH_LABEL[brand], { screenChanges: true }),
        base({ action: { kind: 'fail', reason: 'Owner said no' } }),
      ],
      false,
    );
    await final;
    expect(phone.system.wifi).toBe(true);
  });

  it('opens an app by its name and sets the volume, with no confirmation', async () => {
    const phone = newSystemPhone({ brand });
    const name = brand === 'pixel' ? 'Calculator' : 'Calculadora';
    const { final, confirmation } = run(phone, [
      base({ action: { kind: 'openApp', name } }),
      base({ action: { kind: 'setVolume', stream: 'media', level: 30 } }),
      complete('Listo.'),
    ]);
    expect(await final).toMatchObject({ phase: 'done' });
    expect(phone.currentScreen).toBe('calculator');
    expect(phone.system.volume.media).toBe(30);
    expect(confirmation.asked).toHaveLength(0);
  });
});
