import { type ConfirmSheetPort, type DialogPort, VoiceConfirmation } from '@baqueano/core';
import { PermissionsAndroid } from 'react-native';

import { confirmSheet, dialog } from '../../modules/agent-os';

/**
 * Asks for the microphone while the app is in front, before a run starts: asked later, the
 * permission dialog ends up under the confirmation sheet (an accessibility overlay is always on
 * top). A "no" leaves confirmations to the on-screen buttons; the question is still spoken.
 */
export async function requestMicrophone(): Promise<boolean> {
  const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  if (await PermissionsAndroid.check(permission)) return true;
  const result = await PermissionsAndroid.request(permission, {
    title: 'Micrófono',
    message:
      'Baqueano te escucha solo cuando te hace una pregunta, para que puedas contestar con la voz.',
    buttonPositive: 'Permitir',
    buttonNegative: 'Ahora no',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/** Never asks for permissions: the native side speaks the question, then listens if it can. */
export const nativeDialog: DialogPort = {
  ask: (question) => dialog.ask(question),
  cancel: () => dialog.cancel(),
};

export const nativeConfirmSheet: ConfirmSheetPort = {
  show: (request) => confirmSheet.show(request),
  hide: () => confirmSheet.hide(),
};

/** Spoken question + big Yes/No sheet; the first answer wins. */
export const voiceConfirmation = new VoiceConfirmation({
  dialog: nativeDialog,
  sheet: nativeConfirmSheet,
});
