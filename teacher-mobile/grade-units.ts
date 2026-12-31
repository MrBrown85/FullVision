// @ts-check
/* grade-units.ts — the grading screen's cards in order: a student each, or a group each. */

import type { Assessment } from '../data-api/assessments.ts';
import { readGroupOf } from '../data-api/groupRows.ts';
import { readGradeUnits } from '../data-api/groups.ts';
import { type StudentId, toClassId } from '../data-api/ids.ts';
import { readMark } from '../data-api/marks.ts';
import { readStudents } from '../data-api/students.ts';
import { Grading, cellOf, pieceAt } from './grade-shared.ts';

/* ── Student Card Swiper Screen ─────────────────────────────── */
/* ── Group work (Group grading, shared/data.js) ─────────────────
       Pair and Group work is graded one group at a time, as on the desktop.
       The strip shows a circle per group (G1, G2 …); a group's card lists its
       members, each with their own M | EXC | LATE and a ⋯ button whose sheet
       has Grade Separately; its levels are those of the member the group's
       grade is copied from, and saving them fills every member. A member
       graded separately gets a card of their own after their group, with
       Graded Separately From and Back to Group Grade (which asks first). */

// The swiper's cards in order: on group work a card per group (drawn from
// the member its grade comes from), each followed by its members graded
// separately, then the students in no group (groupGradingUnits, shared
// with the desktop); on other work a card per student.
// Is this the last card: in one student's work, the last piece.
export function _lastCard(units: PhoneGradeUnit[], idx: number) {
  if (Grading._student)
    return (
      (Grading._swiperAid == null ? -1 : Grading._student.aids.indexOf(Grading._swiperAid)) >=
      Grading._student.aids.length - 1
    );
  return idx >= units.length - 1;
}
export function _swiperUnits(cid: string, a: Assessment | null) {
  const all = _allUnits(cid, a);
  if (!Grading._onlyIds || !a || a.id !== Grading._onlyAid) return all;
  // Where a unit (a group shows once) falls in the list: its first member's place.
  const at = function (u: PhoneGradeUnit) {
    const ids: readonly string[] = u.view ? u.view.members : [u.st.id];
    let best = -1;
    ids.forEach(function (m: string) {
      const i = (Grading._onlyIds as string[]).indexOf(m);
      if (i !== -1 && (best === -1 || i < best)) best = i;
    });
    return best;
  };
  const kept = all.filter(function (u: PhoneGradeUnit) {
    return at(u) !== -1;
  });
  if (Grading._onlyOrdered)
    kept.sort(function (x: PhoneGradeUnit, y: PhoneGradeUnit) {
      return at(x) - at(y);
    });
  return kept;
}
function _allUnits(cid: string, a: Assessment | null): PhoneGradeUnit[] {
  const classId = toClassId(cid);
  const students = readStudents(classId, 'lastName');
  const units = a && readGradeUnits(classId, a.id);
  if (!a || !units)
    return students.map(function (st) {
      return { st: st, label: st.name };
    });
  const byId = new Map(students.map(st => [st.id, st]));
  return units.flatMap(function (u): PhoneGradeUnit[] {
    // A group's card is the mark of its first member who isn't Missing or Excused.
    const isOut = (id: StudentId) => readMark(cellOf(cid, id, a.id)).locked;
    const source = u.group ? u.members.find(id => !isOut(id)) || u.members[0] : u.studentId;
    const st = byId.get(source || u.studentId);
    if (!st) return [];
    const group = readGroupOf(classId, st.id, a.id);
    if (!u.group || !group) return [{ st: st, label: st.name, separateFrom: group }];
    return [{ st: st, label: u.group, view: { members: group.members, linked: u.members } }];
  });
}
// Which card a student is graded on: their own, or their group's.
export function studentCardIndex(cid: string, aid: string, sid: string) {
  const a = pieceAt(cid, aid);
  if (!a) return -1;
  return _swiperUnits(cid, a).findIndex(function (u: PhoneGradeUnit) {
    return u.view ? u.view.linked.some(id => id === sid) : u.st.id === sid;
  });
}
// The students a card's Return returns: the group's linked members, or the one student.
export function _cardReturnIds(unit: PhoneGradeUnit): readonly StudentId[] {
  return unit.view ? unit.view.linked : [unit.st.id];
}
// The cards' units as renderSwiper drew them: a save does not sort the class again.
export function _drawnUnits(cid: string, a: Assessment) {
  return Grading._drawn && Grading._drawn.cid === cid && Grading._drawn.aid === a.id
    ? Grading._drawn.units
    : _swiperUnits(cid, a);
}
