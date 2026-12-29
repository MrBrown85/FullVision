// @ts-check
/* grade-card-keys.ts — one level written under a criterion's score keys, undoable as one. */

import { Grader } from '../shared/grader.ts';
import { Grading } from './grade-shared.ts';
import { _currentEntry } from './grade-rubric.ts';

// Write a six-point score (0 clears) under every key of the criterion.
export function _writeSix(cid: string, sid: string, found: PhoneFoundCriterion, key: number | null) {
  var s = key ? RubricScale.toStored(found.rubric, key) : null;
  _writeCriterion(cid, sid, found, s ? s.level : 0, s ? s.mod : 0);
}
/* Write one level (and ±) under every key of a criterion, undoable as one. */
export function _writeCriterion(
  cid: string,
  sid: string,
  found: PhoneFoundCriterion,
  level: number,
  mod: number,
  plusMinus?: boolean,
) {
  _writeKeys(cid, sid, found.assessment as FvAssessment, rubricCriterionScoreKeys(found.crit), level, mod, plusMinus);
}
/* Write one level (and ±) under several score keys, undoable as one.
       `plusMinus` says the tap was a + or −, not a level. */
export function _writeKeys(
  cid: string,
  sid: string,
  assessment: FvAssessment,
  keys: string[],
  level: number,
  mod: number,
  plusMinus?: boolean,
) {
  var aid = assessment.id;
  var prev = keys.map(function (tid: string) {
    var e = _currentEntry(cid, sid, aid, tid);
    return { tid: tid, prev: e ? [JSON.parse(JSON.stringify(e))] : [] };
  });
  Grading._undoStack.push({ cid: cid, sid: sid, aid: aid, multi: prev });
  if (Grading._undoStack.length > 20) Grading._undoStack.shift();
  keys.forEach(function (tid: string) {
    if (plusMinus) Grader.setPlusMinusOnPhone(cid, sid, aid, tid, level, mod || 0, '');
    else Grader.setLevelOnPhone(cid, sid, aid, tid, level, mod || 0);
  });
}
