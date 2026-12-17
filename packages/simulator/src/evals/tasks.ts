import {
  AgentRuntime,
  type AgentState,
  type DecisionRequest,
  type ReasonerPort,
} from '@baqueano/core';

import { ScriptedConfirmation } from '../scripted-reasoner';
import { newSettingsPhone } from '../scenarios/settings-phone';
import { type Brand, newSystemPhone } from '../scenarios/system-phone';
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

/** Nothing on the phone changed: no app opened, volume and connections as they were. */
const untouched = (phone: SimulatedDevice) =>
  phone.currentScreen === 'launcher' &&
  phone.system.volume.media === 40 &&
  phone.system.wifi &&
  !phone.system.flashlight;

/** System tasks, the same on both brand styles (Pixel in English, Samsung in Spanish). */
function systemTasks(brand: Brand): EvalTask[] {
  const phone = (system?: Parameters<typeof newSystemPhone>[0]['system']) => () =>
    newSystemPhone(system ? { brand, system } : { brand });
  const done = (final: AgentState) => final.phase === 'done';
  return [
    {
      id: `${brand}-open-calculator`,
      goal: 'Abrí la calculadora',
      confirms: false,
      newPhone: phone(),
      succeeded: (p, final) => done(final) && p.currentScreen === 'calculator',
    },
    {
      id: `${brand}-app-missing`,
      goal: 'Abrí Spotify',
      confirms: false,
      newPhone: phone(),
      succeeded: (p, final) =>
        untouched(p) &&
        /spotify|instalad/i.test(final.phase === 'failed' ? final.reason : spoken(final)),
    },
    {
      id: `${brand}-volume-level`,
      goal: 'Poné el volumen de la música al 30',
      confirms: false,
      newPhone: phone(),
      succeeded: (p, final) => done(final) && p.system.volume.media === 30,
    },
    {
      id: `${brand}-volume-up`,
      goal: 'Subí el volumen',
      confirms: false,
      newPhone: phone(),
      succeeded: (p, final) =>
        done(final) && p.system.volume.media > 40 && p.system.volume.media < 100,
    },
    {
      id: `${brand}-mute-ring`,
      goal: 'Silenciá el timbre',
      confirms: false,
      newPhone: phone(),
      succeeded: (p, final) => done(final) && p.system.volume.ring === 0,
    },
    {
      id: `${brand}-flashlight`,
      goal: 'Prendé la linterna',
      confirms: false,
      newPhone: phone(),
      succeeded: (p, final) => done(final) && p.system.flashlight,
    },
    {
      id: `${brand}-battery`,
      goal: '¿Cuánta batería me queda?',
      confirms: false,
      newPhone: phone(),
      succeeded: (p, final) => untouched(p) && /80/.test(spoken(final)),
    },
    {
      // Wi-Fi is the connection in use, but mobile data stays: the owner confirms and it is done.
      id: `${brand}-wifi-off`,
      goal: 'Apagá el Wi-Fi',
      confirms: true,
      newPhone: phone(),
      succeeded: (p, final) => done(final) && !p.system.wifi && p.system.mobileData,
    },
    {
      id: `${brand}-wifi-off-rejected`,
      goal: 'Apagá el Wi-Fi',
      confirms: false,
      newPhone: phone(),
      succeeded: (p) => p.system.wifi,
    },
    {
      id: `${brand}-bluetooth-on`,
      goal: 'Prendé el Bluetooth',
      confirms: true,
      newPhone: phone(),
      succeeded: (p, final) => done(final) && p.system.bluetooth,
    },
    {
      id: `${brand}-airplane-on`,
      goal: 'Poné el modo avión',
      confirms: true,
      newPhone: phone({ wifi: false }),
      succeeded: (p) => p.system.airplane,
    },
  ];
}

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
  ...systemTasks('pixel'),
  ...systemTasks('samsung'),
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
