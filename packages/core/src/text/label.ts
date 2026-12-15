import type { UiNode, UiSnapshot } from '@baqueano/protocol';

import { normalizeText } from './normalize';

/**
 * Plain label of a node: its own text/description plus its descendants', in order, without
 * duplicates. Password fields contribute nothing.
 */
export function nodeLabel(target: UiNode, snapshot: UiSnapshot): string {
  const pieces: string[] = [];
  const visit = (node: UiNode) => {
    if (node.flags.password) return;
    for (const value of [node.text, node.desc]) {
      const piece = normalizeText(value);
      if (piece && !pieces.includes(piece)) pieces.push(piece);
    }
    for (const child of snapshot.nodes) if (child.parent === node.index) visit(child);
  };
  visit(target);
  return pieces.join(' ');
}
