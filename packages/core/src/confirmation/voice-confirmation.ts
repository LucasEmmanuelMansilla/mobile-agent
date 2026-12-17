import type { UiSnapshot } from '@baqueano/protocol';

import type { Decision } from '../domain/types';
import type { ConfirmationPort, ConfirmSheetPort, DialogPort } from '../ports/types';
import { interpretAnswer } from './answer';
import { confirmationQuestion } from './question';

export type VoiceConfirmationPorts = { dialog: DialogPort; sheet: ConfirmSheetPort };

/**
 * Confirmation for people who cannot see or touch the screen: the question is spoken and shown
 * on a big Yes/No sheet at the same time, and the first answer wins. Unclear speech is asked
 * once more; silence or a second unclear answer counts as no. Never throws: a broken microphone
 * leaves the buttons, a broken sheet leaves the voice, and if both fail the answer is no.
 */
export class VoiceConfirmation implements ConfirmationPort {
  readonly #dialog: DialogPort;
  readonly #sheet: ConfirmSheetPort;

  constructor(ports: VoiceConfirmationPorts) {
    this.#dialog = ports.dialog;
    this.#sheet = ports.sheet;
  }

  confirm(decision: Decision, _reasons: string[], snapshot?: UiSnapshot): Promise<boolean> {
    const { question, app, detail } = confirmationQuestion(decision, snapshot);
    return new Promise<boolean>((resolve) => {
      let settled = false;
      let sheetBroken = false;
      let micBroken = false;

      const finish = (answer: boolean) => {
        if (settled) return;
        settled = true;
        this.#dialog.cancel();
        this.#sheet.hide();
        resolve(answer);
      };
      const bothBroken = () => {
        if (sheetBroken && micBroken) finish(false);
      };

      this.#sheet
        .show(detail === undefined ? { question, app } : { question, app, detail })
        .then(finish, () => {
          sheetBroken = true;
          bothBroken();
        });

      const listen = async () => {
        for (const prompt of [question, `No te entendí. ${question}`]) {
          if (settled) return;
          const answer = interpretAnswer((await this.#dialog.ask(prompt)) ?? '');
          if (answer !== 'unclear') return finish(answer === 'yes');
        }
        finish(false);
      };
      listen().catch(() => {
        micBroken = true;
        bothBroken();
      });
    });
  }
}
