import { z } from 'zod';

import type { Result } from './result';

const coordinate = z.int().nonnegative();

const Bounds = z.strictObject({
  left: coordinate,
  top: coordinate,
  right: coordinate,
  bottom: coordinate,
});

const NodeFlags = z.strictObject({
  clickable: z.boolean(),
  longClickable: z.boolean(),
  scrollable: z.boolean(),
  editable: z.boolean(),
  checkable: z.boolean(),
  checked: z.boolean(),
  focused: z.boolean(),
  selected: z.boolean(),
  enabled: z.boolean(),
  password: z.boolean(),
});

const UiNode = z.strictObject({
  /** Short per-snapshot id the LLM refers to, e.g. `[12]`. */
  index: z.int().positive(),
  /** Structural key that survives across snapshots (used by memory and diffs). */
  key: z.string().min(1),
  /** `index` of the parent node, if it is part of the snapshot. */
  parent: z.int().positive().optional(),
  /** Simple class name, e.g. `Button`, `Switch`, `RecyclerView`. */
  role: z.string().min(1),
  text: z.string().optional(),
  desc: z.string().optional(),
  hint: z.string().optional(),
  resourceId: z.string().optional(),
  bounds: Bounds,
  flags: NodeFlags,
});

const UiSnapshotShape = z.strictObject({
  id: z.string().min(1),
  /** Epoch milliseconds. */
  capturedAt: z.int().nonnegative(),
  packageName: z.string().min(1),
  screen: z.strictObject({ width: z.int().positive(), height: z.int().positive() }),
  /** Flattened, pre-filtered visible nodes in document order. */
  nodes: z.array(UiNode),
});

const UiSnapshotSchema = UiSnapshotShape.superRefine((snapshot, ctx) => {
  const indexes = new Set<number>();
  for (const node of snapshot.nodes) {
    if (indexes.has(node.index)) {
      ctx.addIssue({ code: 'custom', message: `duplicate node index ${node.index}` });
    }
    indexes.add(node.index);

    const { left, top, right, bottom } = node.bounds;
    if (right < left || bottom < top) {
      ctx.addIssue({ code: 'custom', message: `inverted bounds on node ${node.index}` });
    }
  }
  for (const node of snapshot.nodes) {
    if (node.parent === undefined) continue;
    if (node.parent === node.index) {
      ctx.addIssue({ code: 'custom', message: `node ${node.index} is its own parent` });
    } else if (!indexes.has(node.parent)) {
      ctx.addIssue({
        code: 'custom',
        message: `node ${node.index} references unknown parent ${node.parent}`,
      });
    }
  }
});

export type UiNode = z.infer<typeof UiNode>;
export type UiSnapshot = z.infer<typeof UiSnapshotShape>;

/** Validates untrusted input (from native) into a UiSnapshot. Never throws. */
export function parseUiSnapshot(input: unknown): Result<UiSnapshot, string> {
  const parsed = UiSnapshotSchema.safeParse(input);
  if (parsed.success) return { ok: true, value: parsed.data };
  const error = parsed.error.issues
    .map((issue) =>
      issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
    )
    .join('; ');
  return { ok: false, error };
}

/** JSON Schema of the snapshot contract, shared with the Kotlin producer's contract tests. */
export const uiSnapshotJsonSchema = z.toJSONSchema(UiSnapshotShape);
