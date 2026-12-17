import type { UiNode, UiSnapshot } from '@baqueano/protocol';

import type { Expectation } from '../domain/types';
import { normalizeText } from '../text/normalize';

export type VerifyFailure =
  'WrongScreen' | 'UnexpectedDialog' | 'NoEffect' | 'TextNotFound' | 'TextStillPresent';

export type VerifyResult = { met: true } | { met: false; reason: VerifyFailure; detail: string };

const DIALOG_IDS = new Set([
  'android:id/alertTitle',
  'android:id/message',
  'android:id/button1',
  'android:id/button2',
  'android:id/parentPanel',
]);

const isInteractive = ({ flags }: UiNode) =>
  flags.clickable || flags.longClickable || flags.editable || flags.scrollable || flags.checkable;

const isDialogMarker = (node: UiNode) =>
  /dialog/i.test(node.role) || (node.resourceId !== undefined && DIALOG_IDS.has(node.resourceId));

/** True if anything visible differs: texts, bounds, flags (e.g. a toggled switch) or the app. */
export function contentChanged(before: UiSnapshot, after: UiSnapshot): boolean {
  const signature = (s: UiSnapshot) =>
    JSON.stringify([
      s.packageName,
      s.nodes.map((n) => [n.role, n.text, n.desc, n.hint, n.resourceId, n.bounds, n.flags]),
    ]);
  return signature(before) !== signature(after);
}

/** 32-bit FNV-1a, as 8 hex chars. */
function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Identity of a screen regardless of its content: the app plus the set of interactive
 * (role, resource-id) pairs. Scrolling, new texts or toggles keep the same fingerprint.
 */
export function screenFingerprint(snapshot: UiSnapshot): string {
  const parts = new Set(
    snapshot.nodes.filter(isInteractive).map((n) => `${n.role}#${n.resourceId ?? ''}`),
  );
  return fnv1a([snapshot.packageName, ...[...parts].sort()].join('|'));
}

function searchableTexts(snapshot: UiSnapshot): string[] {
  return snapshot.nodes
    .filter((n) => !n.flags.password)
    .flatMap((n) => [normalizeText(n.text), normalizeText(n.desc)])
    .filter(Boolean)
    .map((t) => t.toLowerCase());
}

function containsText(snapshot: UiSnapshot, needle: string): boolean {
  const target = normalizeText(needle).toLowerCase();
  return searchableTexts(snapshot).some((text) => text.includes(target));
}

/** Dialog markers present after the action that were not there before. */
function newDialogMarkers(before: UiSnapshot, after: UiSnapshot): UiNode[] {
  const key = (n: UiNode) => `${n.role}|${n.resourceId ?? ''}|${normalizeText(n.text)}`;
  const existing = new Set(before.nodes.filter(isDialogMarker).map(key));
  return after.nodes.filter((n) => isDialogMarker(n) && !existing.has(key(n)));
}

const failure = (reason: VerifyFailure, detail: string): VerifyResult => ({
  met: false,
  reason,
  detail,
});

/**
 * Deterministic post-action check. Order: right app → no surprise dialog → the screen
 * changed (if expected) → expected text appeared → text disappeared.
 */
export function verify(
  before: UiSnapshot,
  after: UiSnapshot,
  expectation: Expectation,
): VerifyResult {
  const { inApp, screenChanges, textAppears, textDisappears } = expectation;

  if (inApp && after.packageName !== inApp) {
    return failure('WrongScreen', `Expected ${inApp}, got ${after.packageName}`);
  }

  const appeared = textAppears ? containsText(after, textAppears) : undefined;

  const dialog = newDialogMarkers(before, after);
  if (dialog.length > 0 && !appeared) {
    const title =
      dialog.find((n) => n.resourceId === 'android:id/alertTitle') ?? dialog.find((n) => n.text);
    return failure(
      'UnexpectedDialog',
      `A dialog appeared: "${normalizeText(title?.text) || 'untitled'}"`,
    );
  }

  if (screenChanges && !contentChanged(before, after)) {
    return failure('NoEffect', 'The screen did not change');
  }

  if (textAppears && !appeared) {
    return failure('TextNotFound', `Expected text not on screen: "${textAppears}"`);
  }

  // Text belongs to its app: once that app is gone, so is the text, even if the new screen
  // happens to show the same word (the launcher's "WhatsApp" icon after leaving WhatsApp).
  const leftTheApp = after.packageName !== before.packageName;
  if (textDisappears && !leftTheApp && containsText(after, textDisappears)) {
    return failure('TextStillPresent', `Text still on screen: "${textDisappears}"`);
  }

  return { met: true };
}
