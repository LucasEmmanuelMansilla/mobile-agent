import type { UiNode, UiSnapshot } from '@baqueano/protocol';

import type { Decision } from '../domain/types';
import { nodeLabel } from '../text/label';

export type SafetyAssessment = { irreversible: boolean; reasons: string[] };

export type SafetyPolicy = {
  /** Extra packages where every device action needs confirmation. */
  sensitivePackages?: RegExp[];
};

/**
 * Verbs that commit something in the real world (bilingual: the phone UI may be in English
 * while the apps are in Spanish). Matched as whole words, lowercase and without accents.
 * Deliberately excluded because they appear everywhere as labels: "compra", "pago", "post".
 */
const IRREVERSIBLE_VERBS = new RegExp(
  '\\b(' +
    [
      'enviar',
      'envia',
      'comprar',
      'pagar',
      'confirmar',
      'eliminar',
      'elimina',
      'borrar',
      'borra',
      'transferir',
      'publicar',
      'suscribir(?:me|se)?',
      'llamar',
      'finalizar compra',
      'send',
      'buy',
      'purchase',
      'pay',
      'confirm',
      'delete',
      'remove',
      'transfer',
      'publish',
      'subscribe',
      'call',
      'checkout',
      'place order',
      // Managing apps: never part of "closing" an app.
      'forzar detencion',
      'force stop',
      'desinstalar',
      'uninstall',
      'clear (?:storage|data|cache)',
    ].join('|') +
    ')\\b',
);

const DEFAULT_SENSITIVE_PACKAGES: RegExp[] = [
  /bank/i,
  /banco/i,
  /^com\.mercadopago/,
  /^com\.paypal/,
  /^com\.google\.android\.apps\.walletnfcrel$/,
  /^com\.google\.android\.apps\.authenticator2$/,
  /^com\.android\.vending$/,
  /^com\.x8bit\.bitwarden/,
  /^com\.lastpass/,
  /^com\.agilebits\.onepassword/,
];

const MESSAGING_PACKAGES = new Set([
  'com.whatsapp',
  'com.whatsapp.w4b',
  'org.telegram.messenger',
  'com.google.android.apps.messaging',
  'com.facebook.orca',
  'com.instagram.android',
]);

const SLIDER_ROLE = /seekbar|slider/i;

/**
 * The checkable node a tap would flip: the target itself, or the single checkable descendant
 * of a clickable row (Android settings rows wrap a non-clickable Switch).
 */
function toggledBy(target: UiNode, snapshot: UiSnapshot): UiNode | undefined {
  if (target.flags.checkable) return target;
  // A scrollable list is not a settings row, even if it holds a single switch.
  if (target.flags.scrollable) return undefined;
  const found: UiNode[] = [];
  const visit = (node: UiNode) => {
    for (const child of snapshot.nodes) {
      if (child.parent !== node.index) continue;
      if (child.flags.checkable) found.push(child);
      visit(child);
    }
  };
  visit(target);
  return found.length === 1 ? found[0] : undefined;
}

const onOff = (checked: boolean) => (checked ? 'on' : 'off');

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * Deterministic second opinion on whether a decision needs human confirmation. It only
 * escalates (never downgrades the model's own flag) and is independent of the LLM, so a
 * prompt injected through screen content cannot talk it out of asking.
 */
export function assessDecision(
  decision: Decision,
  snapshot: UiSnapshot,
  policy: SafetyPolicy = {},
): SafetyAssessment {
  const reasons: string[] = [];
  const { action } = decision;
  const sensitive = [...DEFAULT_SENSITIVE_PACKAGES, ...(policy.sensitivePackages ?? [])];
  const isSensitive = (pkg: string) => sensitive.some((pattern) => pattern.test(pkg));

  if (decision.irreversible) reasons.push('declared irreversible by the model');

  const isDeviceAction = ![
    'remember',
    'completeSubGoal',
    'fail',
    'answer',
    'say',
    'askUser',
  ].includes(action.kind);
  if (isDeviceAction && isSensitive(snapshot.packageName)) {
    reasons.push(`sensitive app: ${snapshot.packageName}`);
  }

  if (action.kind === 'launchApp' && isSensitive(action.packageName)) {
    reasons.push(`opens a sensitive app: ${action.packageName}`);
  }

  // Taps and scrolls that change a value (toggles, sliders) in any app, settings included.
  const targetIndex =
    action.kind === 'tap' || action.kind === 'scroll' ? action.target?.index : undefined;
  const stateTarget = snapshot.nodes.find((n) => n.index === targetIndex);
  if (stateTarget && SLIDER_ROLE.test(stateTarget.role)) {
    reasons.push(`adjusts the slider "${nodeLabel(stateTarget, snapshot)}"`);
  } else if (stateTarget && action.kind === 'tap') {
    const toggle = toggledBy(stateTarget, snapshot);
    if (toggle) {
      const { checked } = toggle.flags;
      reasons.push(
        `toggles "${nodeLabel(stateTarget, snapshot)}" (${onOff(checked)} → ${onOff(!checked)})`,
      );
    }
  }

  if (action.kind === 'tap' || action.kind === 'type') {
    const target = snapshot.nodes.find((n) => n.index === action.target.index);
    if (target) {
      const label = nodeLabel(target, snapshot);
      if (IRREVERSIBLE_VERBS.test(fold(label))) reasons.push(`irreversible action: "${label}"`);
      if (action.kind === 'type' && target.flags.password) {
        reasons.push('types into a password field');
      }
    }
    if (action.kind === 'type' && action.submit && MESSAGING_PACKAGES.has(snapshot.packageName)) {
      reasons.push(`submits a message in ${snapshot.packageName}`);
    }
  }

  return { irreversible: reasons.length > 0, reasons };
}

/** Adapter for the engine's `isIrreversible` hook. */
export const isIrreversible = (decision: Decision, snapshot: UiSnapshot, policy?: SafetyPolicy) =>
  assessDecision(decision, snapshot, policy).irreversible;
