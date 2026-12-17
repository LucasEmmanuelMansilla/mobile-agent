/** How the LLM points at a node: the per-snapshot index shown as `[n]` in the context. */
export type NodeRef = { index: number };

export type ScrollDirection = 'up' | 'down' | 'left' | 'right';

/** Settings pages opened through Android's own intents: the same on every brand. */
export const SETTINGS_PAGES = [
  'wifi',
  'bluetooth',
  'internet',
  'mobileData',
  'airplane',
  'location',
  'display',
  'sound',
  'battery',
  'nfc',
  'hotspot',
  'notifications',
  'apps',
  'accessibility',
  'dateTime',
  'language',
  'settings',
] as const;
export type SettingsPage = (typeof SETTINGS_PAGES)[number];

export const VOLUME_STREAMS = ['media', 'ring', 'notification', 'alarm'] as const;
export type VolumeStream = (typeof VOLUME_STREAMS)[number];

/** One atomic action the agent can take. Vision actions (requestVision/tapAt) come in phase 3. */
export type AgentAction =
  | { kind: 'tap'; target: NodeRef }
  | { kind: 'type'; target: NodeRef; text: string; submit?: boolean }
  | { kind: 'scroll'; direction: ScrollDirection; target?: NodeRef }
  | { kind: 'back' }
  | { kind: 'home' }
  | { kind: 'launchApp'; packageName: string }
  /** Opens an installed app by the name the owner says, matched on the phone itself. */
  | { kind: 'openApp'; name: string }
  | { kind: 'openSettings'; page: SettingsPage }
  /** `level` in percent (0 mutes), or one notch `up`/`down`. */
  | { kind: 'setVolume'; stream: VolumeStream; level?: number; direction?: 'up' | 'down' }
  | { kind: 'flashlight'; on: boolean }
  /** Battery, volume, connections and flashlight, read from Android. */
  | { kind: 'deviceStatus' }
  | { kind: 'wait'; ms: number }
  | { kind: 'remember'; key: string; value: string }
  | { kind: 'completeSubGoal'; summary: string }
  | { kind: 'fail'; reason: string }
  /** Final reply to a question ("¿qué hay en pantalla?"): ends the task, spoken to the owner. */
  | { kind: 'answer'; text: string }
  /** Tells the owner something and keeps going on the same screen. */
  | { kind: 'say'; text: string }
  /** Asks the owner (e.g. which of two contacts) and waits for the spoken answer. */
  | { kind: 'askUser'; text: string };

/** Actions that touch the device (as opposed to bookkeeping like remember/completeSubGoal/fail). */
export type DeviceAction = Extract<
  AgentAction,
  { kind: 'tap' | 'type' | 'scroll' | 'back' | 'home' | 'launchApp' | 'wait' } | SystemAction
>;

/**
 * Actions done through Android's APIs rather than on the screen: Android's answer (and its
 * detail) is the verification, since the screen may not change at all.
 */
export type SystemAction = Extract<
  AgentAction,
  { kind: 'openApp' | 'openSettings' | 'setVolume' | 'flashlight' | 'deviceStatus' }
>;

const SYSTEM_KINDS: ReadonlySet<AgentAction['kind']> = new Set([
  'openApp',
  'openSettings',
  'setVolume',
  'flashlight',
  'deviceStatus',
]);

export const isSystemAction = (action: AgentAction): action is SystemAction =>
  SYSTEM_KINDS.has(action.kind);

/** What should be true after the action; checked deterministically by the verifier. */
export type Expectation = {
  /** Package that must be in front afterwards (e.g. still in Settings, or Keep after launching). */
  inApp?: string;
  screenChanges?: boolean;
  textAppears?: string;
  textDisappears?: string;
};

/** One step decided by the LLM. */
export type Decision = {
  /** Where the model believes it is ("Ajustes › Pantalla"), stated before choosing. */
  screen?: string;
  /** Short reasoning, shown in the overlay. */
  thought: string;
  action: AgentAction;
  expectation: Expectation;
  /** Self-declared by the LLM; the safety guard can still escalate it. */
  irreversible: boolean;
};

export type SubGoal = {
  description: string;
  /** Verifiable completion criterion. */
  doneWhen: string;
};

export type Plan = { subGoals: SubGoal[] };

/**
 * What happened with one decision, kept so the model knows what it just did. The target is
 * stored as its label: `[n]` indices are only valid on the screen they came from.
 */
export type StepRecord = {
  thought: string;
  /** Where the model said it was when it took the step. */
  screen?: string;
  action: AgentAction;
  target?: string;
  result: 'ok' | 'unverified' | 'failed' | 'rejected';
  /** Why it was not ok (verifier reason, dispatch error). */
  detail?: string;
};

/** Working memory shared across apps during a task (e.g. prices from Mercado Libre → Keep). */
export type WorkingMemory = Readonly<Record<string, string>>;
