import type { UiNode, UiSnapshot } from '@baqueano/protocol';

import { normalizeText } from '../text/normalize';

export type ContextOptions = {
  /** Labels longer than this are cut and end with `…`. */
  maxLabelLength?: number;
};

// Long enough for a whole chat message: reading it aloud is a core task (A1).
const DEFAULT_MAX_LABEL = 300;
const SEPARATOR = ' · ';
const MASK = '•••';

const normalize = normalizeText;

/** Combines visible text and content description without repeating information. */
function merge(text: string, desc: string): string {
  if (!text) return desc;
  if (!desc) return text;
  const t = text.toLowerCase();
  const d = desc.toLowerCase();
  if (t === d || t.includes(d)) return text;
  if (d.includes(t)) return desc;
  return `${text}${SEPARATOR}${desc}`;
}

const isTappable = (n: UiNode) =>
  n.flags.clickable || n.flags.longClickable || n.flags.editable || n.flags.checkable;

const isInteractive = (n: UiNode) => isTappable(n) || n.flags.scrollable;

function ownLabel(node: UiNode): string {
  if (node.flags.password) return node.text ? MASK : '';
  return merge(normalize(node.text), normalize(node.desc));
}

function flagsOf(node: UiNode): string {
  const { flags } = node;
  const out: string[] = [];
  if (flags.clickable) out.push('clickable');
  if (flags.longClickable) out.push('long-clickable');
  if (flags.editable) out.push('editable');
  if (flags.scrollable) out.push('scrollable');
  if (flags.checkable) out.push('checkable', flags.checked ? 'checked' : 'unchecked');
  if (flags.focused) out.push('focused');
  if (flags.password) out.push('password');
  if (!flags.enabled) out.push('disabled');
  return out.join(', ');
}

function quote(label: string, max: number): string {
  const cut = label.length > max ? `${label.slice(0, max - 1)}…` : label;
  return `"${cut.replace(/"/g, '\\"')}"`;
}

/**
 * Renders a snapshot as compact text for the LLM:
 *
 *   app: <package>
 *   [<index>] <Role> "<label>"[ placeholder "<hint>"] (<flags>)   ← interactive node
 *     · "<text>"                                                  ← standalone text
 *
 * Interactive nodes without any label are dropped (except empty editable fields). Text under a
 * tappable ancestor is folded into that ancestor's label instead of being listed on its own.
 * Password contents are never rendered.
 */
export function buildContext(snapshot: UiSnapshot, options: ContextOptions = {}): string {
  const max = options.maxLabelLength ?? DEFAULT_MAX_LABEL;
  const children = new Map<number, UiNode[]>();
  const byIndex = new Map<number, UiNode>();
  for (const node of snapshot.nodes) {
    byIndex.set(node.index, node);
    if (node.parent !== undefined) {
      const siblings = children.get(node.parent) ?? [];
      siblings.push(node);
      children.set(node.parent, siblings);
    }
  }

  const descendantPieces = (node: UiNode, pieces: string[], seen: Set<string>) => {
    for (const child of children.get(node.index) ?? []) {
      if (child.flags.password) continue;
      const piece = ownLabel(child);
      if (piece && !seen.has(piece.toLowerCase())) {
        seen.add(piece.toLowerCase());
        pieces.push(piece);
      }
      descendantPieces(child, pieces, seen);
    }
    return pieces;
  };

  const labelOf = (node: UiNode) =>
    ownLabel(node) || descendantPieces(node, [], new Set()).join(SEPARATOR);

  const hasTappableAncestor = (node: UiNode): boolean => {
    let parent = node.parent === undefined ? undefined : byIndex.get(node.parent);
    while (parent) {
      if (isTappable(parent)) return true;
      parent = parent.parent === undefined ? undefined : byIndex.get(parent.parent);
    }
    return false;
  };

  /**
   * A label-less toggle (Settings switches keep their title in the row, not in the Switch) must
   * not disappear: its checked state is often the very thing the agent needs to verify.
   */
  const borrowedLabel = (node: UiNode): string => {
    if (!node.flags.checkable || node.parent === undefined) return '';
    const parent = byIndex.get(node.parent);
    return parent ? labelOf(parent) : '';
  };

  const lines = [`app: ${snapshot.packageName}`];
  for (const node of snapshot.nodes) {
    if (isInteractive(node)) {
      const label = labelOf(node) || borrowedLabel(node);
      if (!label && !node.flags.editable) continue;
      const hint = normalize(node.hint);
      const placeholder = !label && hint ? ` placeholder ${quote(hint, max)}` : '';
      lines.push(
        `[${node.index}] ${node.role} ${quote(label, max)}${placeholder} (${flagsOf(node)})`,
      );
    } else if (!node.flags.password && !hasTappableAncestor(node)) {
      const text = ownLabel(node);
      if (text) lines.push(`  · ${quote(text, max)}`);
    }
  }
  return lines.join('\n');
}
