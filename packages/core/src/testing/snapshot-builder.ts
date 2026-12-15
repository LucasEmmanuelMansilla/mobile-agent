import type { UiNode, UiSnapshot } from '@baqueano/protocol';

type Flags = UiNode['flags'];

const NO_FLAGS: Flags = {
  clickable: false,
  longClickable: false,
  scrollable: false,
  editable: false,
  checkable: false,
  checked: false,
  focused: false,
  selected: false,
  enabled: true,
  password: false,
};

export type NodeSpec = Omit<Partial<UiNode>, 'flags'> & {
  index: number;
  flags?: Partial<Flags>;
};

/** Builds a valid UiSnapshot for tests from terse node specs (defaults fill the rest). */
export function snapshot(packageName: string, nodes: NodeSpec[]): UiSnapshot {
  return {
    id: `snap-${packageName}`,
    capturedAt: 0,
    packageName,
    screen: { width: 1080, height: 2460 },
    nodes: nodes.map(({ flags, ...spec }) => ({
      key: `k${spec.index}`,
      role: 'View',
      bounds: { left: 0, top: 0, right: 100, bottom: 100 },
      ...spec,
      flags: { ...NO_FLAGS, ...flags },
    })),
  };
}
