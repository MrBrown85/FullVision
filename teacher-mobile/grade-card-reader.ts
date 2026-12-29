// @ts-check
/* grade-card-reader.ts — the card on screen, as Full Screen (grade-reader.ts) and ⋯ (grade-look.ts) read it. */

import { Grading, _assessmentById } from './grade-shared.ts';
import { MGradeLook } from './grade-look.ts';
import { MGroupRows } from './grade-group-rows.ts';
import { _critState, _isSix, _ownRubric, _rubricViewOn, _sixNow, _tagState } from './grade-rubric.ts';
import { _drawnUnits, _lastCard } from './grade-units.ts';
import { _returnBarParts } from './grade-return-bar.ts';
import { setCriterionMod, setCriterionScore, setScore, setScoreMod } from './grade-card-writes.ts';

/* What Full Screen scores while the paper is read (grade-reader.js): the
       card's marks as a list, one for each criterion (or competency), with
       the buttons of the track. Points and Complete or Incomplete have none:
       the paper alone is shown. */
export function readerModel(cid: string, sid: string, aid: string) {
  var a = _assessmentById(cid, aid);
  if (!a) return null;
  var rubric = _rubricViewOn(cid, a) ? _ownRubric(cid, a) : null;
  var six = rubric ? _isSix(rubric) : null;
  var keys = six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid);
  var items: PhoneReaderItem[] = [];
  if (rubric) {
    items = (rubric.criteria || []).map(function (crit: PhoneCriterion) {
      var st = _critState(cid, sid, aid, crit);
      var value = six ? _sixNow(six, st) : st.level ? roundLevel(st.level) : 0;
      return {
        kind: 'crit',
        id: crit.id,
        name: crit.name || 'Criterion',
        value: value,
        mod: six ? 0 : st.mod,
        level: st.level ? roundLevel(st.level) : 0,
      };
    });
  } else if (!isPointsScored(a) && !isCompletionScored(a)) {
    items = rubricCompetencyRowKeys(cid, a).map(function (tid: string) {
      var tag = getTagById(cid, tid);
      var key = tag ? null : scoreKeyInfo(cid, a, tid);
      var now = _tagState(cid, sid, a, tid);
      return {
        kind: 'tag',
        id: tid,
        name: tag
          ? tag.label || tag.name || tag.shortName || tag.code || ''
          : key
            ? key.label
            : 'No longer in the learning map',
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
    buttons: keys.map(function (k: number) {
      return {
        value: k,
        code: six ? String(k) : levelCode(k),
        tone: six ? RubricScale.tone(six, k) : k,
        six: !!six,
      };
    }),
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
  var a = _assessmentById(cid, Grading._swiperAid);
  var unit = a ? _drawnUnits(cid, a)[Grading._currentIdx] : null;
  if (!a || !unit || !document.getElementById('m-screen-grade-swiper')) return null;
  return {
    cid: cid,
    a: a,
    unit: unit,
    // 'rubric' or 'tags' on work with a rubric of its own, else null.
    // A group's split card is always graded by its rows (grade-group-rows.js).
    scoredBy: _ownRubric(cid, a) && !MGroupRows.on(cid, a, unit) ? (_rubricViewOn(cid, a) ? 'rubric' : 'tags') : null,
    canUnsubmit: MGradePhotos.canUnsubmit(cid, a, unit.st, unit),
  };
}
