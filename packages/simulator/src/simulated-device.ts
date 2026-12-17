import {
  type ActionResult,
  type ActuationPort,
  type DeviceAction,
  type PerceptionPort,
  type ScrollDirection,
  nodeLabel,
} from '@baqueano/core';
import type { UiSnapshot } from '@baqueano/protocol';

/** Which actions trigger a transition. Taps/types match on the target label (substring, any case). */
export type ActionPattern =
  | { kind: 'tap'; label: string }
  | { kind: 'type'; label?: string }
  | { kind: 'scroll'; direction?: ScrollDirection }
  | { kind: 'launchApp'; packageName: string }
  | { kind: 'back' }
  | { kind: 'home' };

/** `from: '*'` applies on every screen. The first matching transition wins. */
export type ScreenTransition = { from: string; on: ActionPattern; to: string };

export type DeviceGraph = {
  start: string;
  screens: Record<string, UiSnapshot>;
  transitions: ScreenTransition[];
};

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
    if (transition) this.go(transition.to);
    else if (action.kind === 'back') this.current = this.history.pop() ?? this.current;

    if (fault?.type === 'dialog') this.go(fault.screen);
    return { ok: true };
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
    default:
      return action.kind === pattern.kind;
  }
}
