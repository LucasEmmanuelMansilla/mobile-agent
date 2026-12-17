import {
  type ActionResult,
  type ActuationPort,
  type DeviceAction,
  type PerceptionPort,
  type ScrollDirection,
  type SettingsPage,
  type SystemAction,
  type VolumeStream,
  isSystemAction,
  nodeLabel,
} from '@baqueano/core';
import type { UiSnapshot } from '@baqueano/protocol';

/** Which actions trigger a transition. Taps/types match on the target label (substring, any case). */
export type ActionPattern =
  | { kind: 'tap'; label: string }
  | { kind: 'type'; label?: string }
  | { kind: 'scroll'; direction?: ScrollDirection }
  | { kind: 'launchApp'; packageName: string }
  | { kind: 'openSettings'; page: SettingsPage }
  | { kind: 'back' }
  | { kind: 'home' };

/**
 * `from: '*'` applies on every screen. The first matching transition wins. `set` changes the
 * phone's state along with the screen (a Wi-Fi switch also turns Wi-Fi off).
 */
export type ScreenTransition = {
  from: string;
  on: ActionPattern;
  to: string;
  set?: Partial<SystemState>;
};

/** What Android knows about the phone: answers system actions and deviceStatus. */
export type SystemState = {
  /** Launchable apps as the launcher names them. */
  apps: { label: string; packageName: string }[];
  volume: Record<VolumeStream, number>;
  hasFlash: boolean;
  flashlight: boolean;
  battery: { level: number; charging: boolean };
  wifi: boolean;
  bluetooth: boolean;
  mobileData: boolean;
  airplane: boolean;
};

export type DeviceGraph = {
  start: string;
  screens: Record<string, UiSnapshot>;
  transitions: ScreenTransition[];
  system?: Partial<SystemState>;
};

const DEFAULT_SYSTEM: SystemState = {
  apps: [],
  volume: { media: 40, ring: 70, notification: 70, alarm: 80 },
  hasFlash: true,
  flashlight: false,
  battery: { level: 80, charging: false },
  wifi: true,
  bluetooth: false,
  mobileData: true,
  airplane: false,
};

/** One notch of the volume keys, in percent (Android uses 15 steps for media). */
const VOLUME_NOTCH = 7;

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/**
 * The apps whose name matches what the owner said: exact name first, then names that start
 * with it, then names that contain it. Same rules as the Kotlin side.
 */
export function matchApps<T extends { label: string }>(apps: readonly T[], name: string): T[] {
  const wanted = fold(name);
  if (!wanted) return [];
  for (const test of [
    (label: string) => label === wanted,
    (label: string) => label.startsWith(wanted),
    (label: string) => label.includes(wanted),
  ]) {
    const found = apps.filter((app) => test(fold(app.label)));
    if (found.length > 0) return found;
  }
  return [];
}

/** One-shot fault consumed by the next action. */
export type Fault =
  { type: 'noEffect' } | { type: 'error'; message: string } | { type: 'dialog'; screen: string };

const ANY_SCREEN = '*';

/**
 * A fake phone: a graph of real (anonymized) screens and the actions that move between them.
 * Implements the perception and actuation ports so full agent runs can be tested in
 * milliseconds without a device, including failures (no effect, errors, surprise dialogs).
 */
/** Placeholder for the latest typed text in a screen definition. */
export const TYPED = '{typed}';

export class SimulatedDevice implements PerceptionPort, ActuationPort {
  /** Every action received, in order. */
  readonly actions: DeviceAction[] = [];
  /** Every text typed, in order. Screens show the latest wherever a node's text is {typed}. */
  readonly typed: string[] = [];
  /** Android's state: volume, connections, flashlight... */
  readonly system: SystemState;
  private current: string;
  private readonly history: string[] = [];
  private readonly faults: Fault[] = [];

  constructor(private readonly graph: DeviceGraph) {
    if (!(graph.start in graph.screens)) {
      throw new Error(`SimulatedDevice: unknown start screen "${graph.start}"`);
    }
    for (const { from, to } of graph.transitions) {
      for (const id of [from, to]) {
        if (id !== ANY_SCREEN) this.assertScreen(id);
      }
    }
    this.current = graph.start;
    this.system = {
      ...DEFAULT_SYSTEM,
      ...graph.system,
      volume: { ...DEFAULT_SYSTEM.volume, ...graph.system?.volume },
    };
  }

  get currentScreen(): string {
    return this.current;
  }

  async snapshot(): Promise<UiSnapshot> {
    return this.screen(this.current);
  }

  injectFault(fault: Fault): void {
    if (fault.type === 'dialog') this.assertScreen(fault.screen);
    this.faults.push(fault);
  }

  async perform(action: DeviceAction): Promise<ActionResult> {
    this.actions.push(action);
    const fault = this.faults.shift();
    if (fault?.type === 'error') return { ok: false, error: fault.message };
    if (isSystemAction(action)) return this.answerSystem(action);

    let targetLabel: string | undefined;
    if (action.kind === 'tap' || action.kind === 'type') {
      const screen = this.screen(this.current);
      const node = screen.nodes.find((n) => n.index === action.target.index);
      if (!node) return { ok: false, error: `Node [${action.target.index}] is not on screen` };
      // A label-less switch toggles its row's setting, as on Android: it answers to the row's label.
      const parent =
        node.parent === undefined ? undefined : screen.nodes.find((n) => n.index === node.parent);
      const own = nodeLabel(node, screen);
      // An empty field shows its hint, so that is what it answers to.
      const label =
        own ||
        (node.flags.checkable && parent ? nodeLabel(parent, screen) : '') ||
        (node.hint ?? '');
      targetLabel = label.toLowerCase();
    }
    if (fault?.type === 'noEffect') return { ok: true };
    if (action.kind === 'type') this.typed.push(action.text);

    const transition = this.graph.transitions.find(
      (t) =>
        (t.from === this.current || t.from === ANY_SCREEN) && matches(t.on, action, targetLabel),
    );
    if (transition) this.follow(transition);
    else if (action.kind === 'back') this.current = this.history.pop() ?? this.current;

    if (fault?.type === 'dialog') this.go(fault.screen);
    return { ok: true };
  }

  /** Android's answer to a system action, as the native module words it. */
  private answerSystem(action: SystemAction): ActionResult {
    const s = this.system;
    switch (action.kind) {
      case 'openApp': {
        const found = matchApps(s.apps, action.name);
        if (found.length === 0) return { ok: false, error: `No app named "${action.name}"` };
        if (found.length > 1) {
          const names = found.map((app) => app.label).join('; ');
          return { ok: false, error: `Several apps match "${action.name}": ${names}` };
        }
        const app = found[0] as { label: string; packageName: string };
        this.transition({ kind: 'launchApp', packageName: app.packageName });
        return { ok: true, detail: `opened "${app.label}"` };
      }
      case 'openSettings':
        this.transition(action);
        return { ok: true };
      case 'setVolume': {
        const now = s.volume[action.stream];
        const next =
          action.level ??
          Math.min(
            100,
            Math.max(0, now + (action.direction === 'down' ? -VOLUME_NOTCH : VOLUME_NOTCH)),
          );
        s.volume[action.stream] = next;
        return { ok: true, detail: `${action.stream} volume is now ${next}%` };
      }
      case 'flashlight':
        if (!s.hasFlash) return { ok: false, error: 'This phone has no flashlight' };
        s.flashlight = action.on;
        return { ok: true, detail: `flashlight is ${action.on ? 'on' : 'off'}` };
      case 'deviceStatus':
        return { ok: true, detail: statusLine(s) };
    }
  }

  private transition(action: DeviceAction) {
    const transition = this.graph.transitions.find(
      (t) => (t.from === this.current || t.from === ANY_SCREEN) && matches(t.on, action),
    );
    if (transition) this.follow(transition);
  }

  private follow(transition: ScreenTransition) {
    if (transition.set) Object.assign(this.system, transition.set);
    this.go(transition.to);
  }

  private go(screen: string) {
    this.history.push(this.current);
    this.current = screen;
  }

  private screen(id: string): UiSnapshot {
    const screen = this.graph.screens[this.assertScreen(id)] as UiSnapshot;
    if (!screen.nodes.some((node) => node.text === TYPED)) return screen;
    const latest = this.typed.at(-1) ?? '';
    return {
      ...screen,
      nodes: screen.nodes.map((node) => (node.text === TYPED ? { ...node, text: latest } : node)),
    };
  }

  private assertScreen(id: string): string {
    if (!(id in this.graph.screens)) throw new Error(`SimulatedDevice: unknown screen "${id}"`);
    return id;
  }
}

function matches(pattern: ActionPattern, action: DeviceAction, targetLabel?: string): boolean {
  switch (pattern.kind) {
    case 'tap':
      return action.kind === 'tap' && !!targetLabel?.includes(pattern.label.toLowerCase());
    case 'type':
      return (
        action.kind === 'type' &&
        (pattern.label === undefined || !!targetLabel?.includes(pattern.label.toLowerCase()))
      );
    case 'scroll':
      return (
        action.kind === 'scroll' && (!pattern.direction || pattern.direction === action.direction)
      );
    case 'launchApp':
      return action.kind === 'launchApp' && action.packageName === pattern.packageName;
    case 'openSettings':
      return action.kind === 'openSettings' && action.page === pattern.page;
    default:
      return action.kind === pattern.kind;
  }
}

const onOff = (on: boolean) => (on ? 'on' : 'off');

/** The phone's state in one line, worded like the native deviceStatus. */
export function statusLine(s: SystemState): string {
  const internet = s.airplane ? 'none' : s.wifi ? 'Wi-Fi' : s.mobileData ? 'mobile data' : 'none';
  const volume = (Object.entries(s.volume) as [VolumeStream, number][])
    .map(([stream, level]) => `${stream} ${level}%`)
    .join(', ');
  return [
    `battery ${s.battery.level}%${s.battery.charging ? ' (charging)' : ''}`,
    `volume ${volume}`,
    `Wi-Fi ${onOff(s.wifi)}`,
    `Bluetooth ${onOff(s.bluetooth)}`,
    `mobile data ${onOff(s.mobileData)}`,
    `airplane mode ${onOff(s.airplane)}`,
    `flashlight ${onOff(s.flashlight)}`,
    `internet via ${internet}`,
  ].join('; ');
}
