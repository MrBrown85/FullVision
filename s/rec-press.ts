// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-press.ts — which press does what on the recording screens
   (s/rec.ts hands every `rec-` press here once the screen is open). One table,
   act name to a small function; the work is in s/rec-flow.ts (the microphone and
   the takes), s/rec-actions.ts (changes to the recording) and s/rec-script.ts. */
import type { StudentPageState } from './student.ts';
export const RecPress = (function () {
  'use strict';

  function table(S: StudentPageState, R: RecScreen, act: string, el: Element) {
    const F = window.RecFlow;
    const A = window.RecActions;
    const T: Record<string, () => unknown> = {
      'rec-back': () => window.RecStudent.exit(),
      'rec-done': () => window.RecStudent.exit(true),
      'rec-reload': () => window.RecStudent.enter(R.aid, R.from),
      'rec-record': () => F.begin(S, R, false),
      'rec-cancel': () => F.cancel(S, R, false),
      'rec-cancel-yes': () => F.cancel(S, R, true),
      'rec-cancel-no': () => {
        const box = document.getElementById('sp-rec-ask');
        if (box) box.hidden = true;
      },
      'rec-go': () => window.RecReady.start(S, R),
      'rec-pause': () => window.RecRecord.togglePause(R),
      'rec-stop': () => F.stop(S, R),
      'rec-play': () => A.play(R, el.getAttribute('data-key') || ''),
      'rec-speed': () => A.speed(el),
      'rec-keep': () => F.keep(S, R),
      'rec-again': () => F.again(S, R),
      'rec-stopped-keep': () => F.keepSaved(S, R, { record: true }),
      'rec-stopped-save': () => F.keepSaved(S, R),
      'rec-stopped-over': () => F.startOver(S, R),
      'rec-mic-retry': () => F.begin(S, R, true),
      'rec-mic-back': () => window.RecStudent.exit(),
    };
    return T[act];
  }

  /**
   * The presses on the list and a part's sheet.
   **/
  function changes(S: StudentPageState, R: RecScreen, act: string, el: Element) {
    const A = window.RecActions;
    const id = el.getAttribute('data-part') || R.sheet || '';
    const T: Record<string, () => unknown> = {
      'rec-sheet': () => A.openSheet(R, id),
      'rec-sheet-close': () => A.closeSheet(R),
      'rec-rename': () => A.startRename(R),
      'rec-rename-cancel': () => {
        R.renaming = '';
        window.RecStudent.paint();
      },
      'rec-redo': () => A.redo(S, R),
      'rec-up': () => A.step(R, R.sheet, -1),
      'rec-down': () => A.step(R, R.sheet, 1),
      'rec-delete': () => {
        R.sheetAsk = 'delete';
        window.RecStudent.paint('#sp-rec-ask-q');
      },
      'rec-delete-yes': () => A.remove(R),
      'rec-delete-no': () => {
        R.sheetAsk = '';
        window.RecStudent.paint('#sp-rec-sheet-title');
      },
      'rec-send': () => A.send(R),
      'rec-unsend': () => (StudentPage as StudentPageFull).askWithdraw(R.aid, 'rec-unsend', () => A.unsend(R)),
      'rec-up-retry': () => A.upload(S, R, el.getAttribute('data-up') || '', true),
      'rec-up-drop': () => A.upload(S, R, el.getAttribute('data-up') || '', false),
      'rec-edit': () => window.RecEdit.open({ aid: R.aid, partId: R.sheet }),
    };
    return T[act];
  }

  function press(S: StudentPageState, R: RecScreen, act: string, el: Element) {
    if (act.indexOf('rec-script') === 0) return window.RecScript.control(act, el, R);
    if (act.indexOf('rec-group') === 0 && window.RecGroup) return window.RecGroup.press(S, R, act, el);
    const fn = table(S, R, act, el) || changes(S, R, act, el);
    if (fn) fn();
  }

  return press;
})();

window.RecPress = RecPress; // bridge until the classic files that read it import it
