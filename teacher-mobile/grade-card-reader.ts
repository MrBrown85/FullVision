// @ts-check
/* grade-card-reader.ts — the card on screen, as Full Screen (grade-reader.ts) and ⋯ (grade-look.ts) read it. */

import { levelOrder } from '../data-api/levelOrder.ts';
import { levelCode } from '../shared/calc.ts';
import { setCriterionMod, setCriterionScore, setScore, setScoreMod } from './grade-card-writes.ts';
import { MGroupRows } from './grade-group-rows.ts';
import { MGradeLook } from './grade-look.ts';
import { _returnBarParts } from './grade-return-bar.ts';
import { _critState, _keyNow, _ownRubric, _rubricViewOn, _tagRows, _tagState } from './grade-rubric.ts';
import { _assessmentById, Grading, cellOf, pieceAt, rawStudent } from './grade-shared.ts';
import { _drawnUnits, _lastCard } from './grade-units.ts';

/* What Full Screen scores while the paper is read (grade-reader.js): the
       card's marks as a list, one for each criterion (or competency), with
       the buttons of the track. Points and Complete or Incomplete have none:
       the paper alone is shown. */
export function readerModel(cid: string, sid: string, aid: string) {
  const a = pieceAt(cid, aid);
  if (!a) return null;
  var cell = cellOf(cid, sid, aid);
  var rubric = _rubricViewOn(cid, a) ? _ownRubric(cid, a) : null;
  // A rubric with levels of its own, scored by its own numbers.
  var six = rubric && rubric.marking.hasOwnLevels ? rubric.marking.levels : null;
  var items: PhoneReaderItem[] = [];
  if (rubric) {
    items = rubric.rows.map(function (row) {
      var now = _critState(cell, row.id);
      return {
        kind: 'crit',
        id: row.id,
        name: row.name,
        value: six ? _keyNow(cell, row.id) : now.level,
        mod: six ? 0 : now.mod,
        level: now.level,
      };
    });
  } else if (a.scoring !== 'points' && a.scoring !== 'complete') {
    items = _tagRows(cid, a).map(function (row) {
      var now = _tagState(cell, row.id);
      return {
        kind: 'tag',
        id: row.id,
        name: row.name,
        value: now.level,
        mod: now.mixed ? 0 : now.mod,
        level: now.level,
      };
    });
  }
  var unit = _drawnUnits(cid, a).find(function (u: PhoneGradeUnit) {
    return u.st.id === sid;
  });
  return {
    name: unit ? MGradeLook.unitName(cid, unit) : '',
    items: items,
    buttons: six
      ? six.map(({ key, level }) => ({ value: key, code: String(key), tone: level as number, six: true }))
      : levelOrder(cell.classId).map(k => ({ value: k, code: levelCode(k), tone: k, six: false })),
    // The bar's buttons for the card on screen (For Revision, Return and Next).
    act: function () {
      var units = _drawnUnits(cid, a);
      return _returnBarParts(cid, a, units[Grading._currentIdx], _lastCard(units, Grading._currentIdx)).act;
    },
  };
}
// A tap on Full Screen's track or its − and +: the card's own writes.
export function readerScore(cid: string, sid: string, aid: string, item: PhoneReaderItem, value: number) {
  if (item.kind === 'crit') setCriterionScore(cid, sid, aid, item.id, value);
  else setScore(cid, sid, aid, item.id, value);
}
export function readerMod(cid: string, sid: string, aid: string, item: PhoneReaderItem, mod: number) {
  if (item.kind === 'crit') setCriterionMod(cid, sid, aid, item.id, mod);
  else setScoreMod(cid, sid, aid, item.id, mod);
}
/* What ⋯ draws its sheet from (grade-look.js): the card on screen's
       piece and unit, and how the piece is scored. Null when no card is up. */
export function moreContext() {
  var cid = Grading._swiperCid as string;
  var a = pieceAt(cid, Grading._swiperAid);
  var unit = a ? _drawnUnits(cid, a)[Grading._currentIdx] : null;
  if (!a || !unit || !document.getElementById('m-screen-grade-swiper')) return null;
  return {
    cid: cid,
    a: a,
    unit: unit,
    // 'rubric' or 'tags' on work with a rubric of its own, else null.
    // A group's split card is always graded by its rows (grade-group-rows.js).
    scoredBy: _ownRubric(cid, a) && !MGroupRows.on(cid, a, unit) ? (_rubricViewOn(cid, a) ? 'rubric' : 'tags') : null,
    canUnsubmit: MGradePhotos.canUnsubmit(
      cid,
      _assessmentById(cid, a.id) as FvAssessment,
      rawStudent(cid, unit.st.id),
      unit,
    ),
  };
}
