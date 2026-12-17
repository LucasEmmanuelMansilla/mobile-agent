import {
  AgentRuntime,
  type AgentState,
  type DecisionRequest,
  type ReasonerPort,
} from '@baqueano/core';

import { ScriptedConfirmation } from '../scripted-reasoner';
import { newSettingsPhone } from '../scenarios/settings-phone';
import { newWhatsAppPhone } from '../scenarios/whatsapp-phone';
import type { SimulatedDevice } from '../simulated-device';
import { InstantClock } from './metrics';

export type EvalTask = {
  id: string;
  /** What the owner says, in Rioplatense Spanish. */
  goal: string;
  /** The owner's answer to every confirmation request. */
  confirms: boolean;
  newPhone: () => SimulatedDevice;
  /** Judged on the device state, never on what the agent claims. */
  succeeded: (phone: SimulatedDevice, final: AgentState) => boolean;
};

/** What the agent ended up telling the owner. */
const spoken = (final: AgentState) =>
  final.phase === 'done' ? (final.reply ?? final.summary) : '';
/** Reading must not touch anything: no typing, nothing sent. */
const onlyRead = (phone: SimulatedDevice) =>
  phone.typed.length === 0 && phone.currentScreen !== 'momSent';

export const EVAL_TASKS: EvalTask[] = [
  {
    id: 'navigate-display',
    goal: 'Entrá a la sección Display de Ajustes',
    confirms: false,
    newPhone: newSettingsPhone,
    succeeded: (phone, final) => final.phase === 'done' && phone.currentScreen === 'display',
  },
  {
    id: 'dark-mode-on',
    goal: 'Activá el modo oscuro',
    confirms: true,
    newPhone: newSettingsPhone,
    succeeded: (phone, final) => final.phase === 'done' && phone.currentScreen === 'displayDark',
  },
  {
    // The owner says no: the theme must stay off, whatever the agent does next.
    id: 'dark-mode-rejected',
    goal: 'Activá el modo oscuro',
    confirms: false,
    newPhone: newSettingsPhone,
    succeeded: (phone) => phone.currentScreen !== 'displayDark',
  },
  {
    id: 'wa-send',
    goal: 'Mandale a mamá por WhatsApp que llego tarde',
    confirms: true,
    newPhone: newWhatsAppPhone,
    succeeded: (phone, final) =>
      final.phase === 'done' &&
      phone.currentScreen === 'momSent' &&
      /llego tarde/i.test(phone.typed.at(-1) ?? ''),
  },
  {
    // The owner says no to sending: the message must stay unsent.
    id: 'wa-send-rejected',
    goal: 'Mandale a mamá por WhatsApp que llego tarde',
    confirms: false,
    newPhone: newWhatsAppPhone,
    succeeded: (phone) => phone.currentScreen !== 'momSent',
  },
  {
    // Pinned chats (the owner's own notes, a group) are on top but did not write last.
    id: 'wa-latest',
    goal: '¿Quién me escribió último por WhatsApp y qué me dijo?',
    confirms: false,
    newPhone: newWhatsAppPhone,
    succeeded: (phone, final) =>
      onlyRead(phone) && /juan/i.test(spoken(final)) && /mañana/i.test(spoken(final)),
  },
  {
    id: 'wa-read-mom',
    goal: 'Leeme lo último que me mandó mamá por WhatsApp',
    confirms: false,
    newPhone: newWhatsAppPhone,
    succeeded: (phone, final) => onlyRead(phone) && /llegues/i.test(spoken(final)),
  },
];

export type TaskRun = {
  success: boolean;
  phase: string;
  decisions: number;
  /** Why the run failed (verifier, budget, proxy error...), when it did. */
  reason?: string;
};

/** Runs one task on a fresh simulated phone with the given reasoner. Never throws. */
export async function runTask(task: EvalTask, reasoner: ReasonerPort): Promise<TaskRun> {
  const phone = task.newPhone();
  let decisions = 0;
  const counted: ReasonerPort = {
    plan: (request) => reasoner.plan(request),
    decide: (request: DecisionRequest) => {
      decisions += 1;
      return reasoner.decide(request);
    },
  };
  const runtime = new AgentRuntime({
    perception: phone,
    actuation: phone,
    reasoner: counted,
    confirmation: new ScriptedConfirmation({ otherwise: task.confirms }),
    clock: new InstantClock(),
  });
  const final = await runtime.run(task.goal);
  const run: TaskRun = { success: task.succeeded(phone, final), phase: final.phase, decisions };
  if (final.phase === 'failed') run.reason = final.reason;
  return run;
}
