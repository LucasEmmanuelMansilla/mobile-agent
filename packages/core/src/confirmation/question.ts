import type { UiSnapshot } from '@baqueano/protocol';

import type { Decision } from '../domain/types';

/** How people call the apps they talk about; unknown ones go by their package. */
const APP_NAMES: Record<string, string> = {
  'com.android.settings': 'Ajustes',
  'com.whatsapp': 'WhatsApp',
  'com.whatsapp.w4b': 'WhatsApp Business',
  'com.google.android.apps.messaging': 'Mensajes',
  'com.google.android.dialer': 'Teléfono',
  'com.android.dialer': 'Teléfono',
  'com.google.android.contacts': 'Contactos',
  'com.google.android.youtube': 'YouTube',
  'com.android.chrome': 'Chrome',
  'org.telegram.messenger': 'Telegram',
  'com.google.android.gm': 'Gmail',
  'com.google.android.calendar': 'Calendario',
  'com.google.android.keep': 'Keep',
  'com.instagram.android': 'Instagram',
  'com.facebook.orca': 'Messenger',
};

export function appName(packageName: string): string {
  return APP_NAMES[packageName] ?? packageName;
}

export type ConfirmationQuestion = { question: string; app: string; detail?: string };

/**
 * The question asked before an irreversible action: the model's own first-person sentence
 * ("Activo el modo oscuro" → "¿Activo el modo oscuro?"), plus the exact text when something is
 * about to be written, so the owner knows what, to whom and where before saying yes.
 */
export function confirmationQuestion(
  decision: Decision,
  snapshot: UiSnapshot | undefined,
): ConfirmationQuestion {
  const app = snapshot ? appName(snapshot.packageName) : 'el teléfono';
  const thought = decision.thought.trim().replace(/^[¿¡]+|[.!?]+$/g, '');
  const base = thought ? `¿${thought}?` : `¿Sigo con esta acción en ${app}?`;
  const { action } = decision;
  if (action.kind === 'type' && action.text.trim()) {
    const text = action.text.trim();
    return { question: `${base} Va a decir: ${text}`, app, detail: text };
  }
  return { question: base, app };
}
