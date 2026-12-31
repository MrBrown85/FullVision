// @ts-check
/* level-sheet.ts — press and hold a level on the phone grader (Nov 2
   mockup, batch 2), moved out of tab-grade.ts as it was. Holding a
   competency's 1–4 button for about half a second opens a sheet: the
   competency, the level, its descriptor, what Proficient means (the I Can
   statements) and the next step (CompetencyWording). Letting go doesn't
   score; a quick tap still does, and a finger that moves first cancels the
   hold. */
import { onChange } from '../data-api/changes.ts';
import { askForWording, type LevelMeaning, readLevelMeaning } from '../data-api/competencyScores.ts';
import { levelWordIn } from '../data-api/grades.ts';
import { toClassId, toLinkedTagId } from '../data-api/ids.ts';
import { Grading } from './grade-shared.ts';

export const MLevelSheet = (function () {
  'use strict';

  const W = window;
  const MC = W.MComponents;

  const HOLD_MS = 450;
  let _hold: { btn: Element; x: number; y: number; shown: boolean; timer: ReturnType<typeof setTimeout> } | null = null;

  // html-safe: the label, level word, descriptor, I Can statements and step go through MC.esc
  function _levelSheetHtml(says: LevelMeaning, word: string, level: number) {
    return (
      '<div class="m-level-sheet">' +
      '<h2 class="m-level-sheet-title">' +
      MC.esc(says.title) +
      '</h2>' +
      '<div class="m-level-sheet-level">' +
      level +
      (word ? ' \u00b7 ' + MC.esc(word) : '') +
      '</div>' +
      (says.words ? '<p>' + MC.esc(says.words) + '</p>' : '') +
      (says.means.length
        ? '<p><b>Proficient means:</b></p><ul>' + says.means.map(x => '<li>' + MC.esc(x) + '</li>').join('') + '</ul>'
        : '') +
      (says.next ? '<p><b>Next step:</b> ' + MC.esc(says.next) + '</p>' : '') +
      '</div>'
    );
  }

  function showLevelSheet(btn: Element) {
    const cid = Grading._swiperCid;
    const tid = btn.getAttribute('data-tid');
    const level = parseInt(btn.getAttribute('data-score') || '', 10);
    if (!cid || !tid || !(level >= 1 && level <= 4)) return;
    const word = levelWordIn(toClassId(cid), level);
    const read = () => readLevelMeaning(toClassId(cid), toLinkedTagId(tid), level);
    const says = read();
    if (!says) return;
    MC.presentSheet(_levelSheetHtml(says, word, level), { half: true });
    if (says.isAll) return;
    // The bank's words fill the sheet when they come.
    askForWording();
    const stop = onChange(function () {
      const now = read();
      const box = document.querySelector('#m-sheet-container .m-level-sheet');
      if (box && now && !now.isAll) return;
      stop();
      // html-safe: _levelSheetHtml escapes what it is given
      if (box && now) box.outerHTML = _levelSheetHtml(now, word, level);
    });
  }

  function _holdDown(e: PointerEvent) {
    // A finger or pen: a mouse's slow click still scores.
    if (e.pointerType === 'mouse') return;
    const btn = (e.target as Element).closest && (e.target as Element).closest('.m-score-btn[data-tid]');
    if (!btn) return;
    if (_hold) clearTimeout(_hold.timer);
    const hold: NonNullable<typeof _hold> = { btn: btn, x: e.clientX, y: e.clientY, shown: false, timer: 0 };
    _hold = hold;
    hold.timer = setTimeout(function () {
      hold.shown = true;
      showLevelSheet(btn as Element);
    }, HOLD_MS);
  }
  function _holdMove(e: PointerEvent) {
    if (!_hold || _hold.shown) return;
    if (Math.abs(e.clientX - _hold.x) + Math.abs(e.clientY - _hold.y) > 10) {
      clearTimeout(_hold.timer);
      _hold = null;
    }
  }
  function _holdUp() {
    if (!_hold) return;
    clearTimeout(_hold.timer);
    if (!_hold.shown) _hold = null;
  }
  // The click that ends a hold is swallowed, so the level isn't scored.
  function _holdClick(e: MouseEvent) {
    if (!_hold) return;
    const held = _hold.shown && _hold.btn.contains(e.target as Node);
    _hold = null;
    if (!held) return;
    e.preventDefault();
    e.stopPropagation();
  }
  document.addEventListener('pointerdown', _holdDown);
  document.addEventListener('pointermove', _holdMove);
  document.addEventListener('pointerup', _holdUp);
  document.addEventListener('pointercancel', _holdUp);
  document.addEventListener('click', _holdClick, true);

  return { show: showLevelSheet };
})();
