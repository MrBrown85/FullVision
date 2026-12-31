// @ts-check
import type { RecScreen } from './rec.ts';
/* rec-trim.js — silence trimmed for you (artboard 42; docs/plans/audio-submissions-plan.md,
   slice A3). After a take, Listen Back takes off the quiet at its start and
   end that AudioPeaks reported (`lead`, `tail`), says how much in "Trimmed 0:04
   of Silence" with Undo, plays what is left, and saves it as a trim (kept
   ranges, like any edit) when the part is kept. The sound itself is never cut:
   Undo, or Edit a Part afterwards, brings it back. A take recovered after a
   call is not trimmed unasked (s/rec-flow.js marks it `trimOff`).

   The decision is RecEditMath.silence; this file is where it shows, plays and
   is saved. Hooks: s/rec-listen.js asks `html`, s/rec-actions.js asks `keepOf`,
   s/rec-flow.js calls `apply` once a part is up. */
import { esc } from '../shared/html.ts';

import type { StudentPageState } from './student.ts';
import type { RecTake, RecPending } from './rec-flow.ts';
export const RecTrim = (function () {
  'use strict';
  let S: StudentPageState | null = null;

  /** What would be trimmed from a take, or null: { keep, gone }.*/
  function of(take: RecTake | RecPending | null) {
    if (!take || take.pending || take.trimOff) return null;
    return window.RecEditMath.silence(take.ms || 0, take.lead || 0, take.tail || 0);
  }

  /** The kept ranges of a take as it will be played and saved.*/
  function keepOf(take: RecTake) {
    const t = of(take);
    return t ? t.keep : [[0, take.ms]];
  }

  /** The length of a take as it will be kept.*/
  function lengthOf(take: RecTake) {
    const t = of(take);
    return t ? Math.max(0, take.ms - t.gone) : take.ms;
  }

  /** The notice under the voice note.*/
  function html(R: RecScreen) {
    const t = of(R.take);
    if (!t) return '';
    return (
      '<div class="sp-rec-trimmed" role="status"><span class="sp-rec-trimmed-ic">' +
      window.RecIcons.icon('scissors', 20, 2) +
      '</span><span class="sp-rec-trimmed-words">' +
      esc('Trimmed ' + window.RecordingModel.fmt(t.gone) + ' of Silence') +
      '</span>' +
      '<button type="button" class="sp-rec-trimmed-undo" data-act="rec-trim-undo">' +
      window.RecIcons.icon('undo2', 14, 2.2) +
      'Undo</button></div>'
    );
  }

  /**
   * A part has just gone up: its trim is saved. Resolves with the part either way.
   **/
  function apply(aid: string, take: RecTake, part: RecPart) {
    const t = of(take);
    if (!t) return Promise.resolve(part);
    return window.RecData.updatePart(aid, part.id, { keep: t.keep }).then(
      () => part,
      () => part,
    );
  }

  StudentPage.addScreens({
    file: 'rec-trim',
    click: function (act: string) {
      const R = S && S.screen === 'rec' && S.rec;
      if (act !== 'rec-trim-undo' || !R || !R.take) return;
      window.RecPlay.stop();
      (R.take as RecTake).trimOff = true;
      window.RecStudent.paint('#sp-rec-title');
    },
    share: function (state) {
      S = state;
    },
  });

  return { of: of, keepOf: keepOf, lengthOf: lengthOf, html: html, apply: apply };
})();

window.RecTrim = RecTrim; // bridge until the classic files that read it import it
