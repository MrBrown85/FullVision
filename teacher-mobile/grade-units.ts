// @ts-check
/* grade-units.ts — the grading screen's cards in order: a student each, or a group each. */

import { Grading } from './grade-shared.ts';

// The card a jump is sliding to: the cards it passes on the way never
// become the one on screen. A second after the jump the cards rule again,
// so a finger that stops the slide is followed.

// Rubric view per assessment (true unless Tags is chosen) and the
// Advanced Rubric checklists open, keyed sid:aid:critId.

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
/* Grading only the work waiting (S7-F2: the row menu's Grade the N
       Waiting, a To Grade row): the students are fixed when the screen
       opens, so a card graded on the way stays in the strip and Return and
       Next goes to the next student in it. */

/* The grader on one student's work (S7-F4: Grade on a To Grade row):
       { cid, sid, aids, kinds } with the student's pieces fixed when it
       opens, a tab for each, one card at a time. Null otherwise. */

// Is this the last card: in one student's work, the last piece.
export function _lastCard(units: PhoneGradeUnit[], idx: number) {
  if (Grading._student)
    return (
      (Grading._swiperAid == null ? -1 : Grading._student.aids.indexOf(Grading._swiperAid)) >=
      Grading._student.aids.length - 1
    );
  return idx >= units.length - 1;
}
export function _swiperUnits(cid: string, a: FvAssessment | null) {
  var all = _allUnits(cid, a);
  if (!Grading._onlyIds || !a || a.id !== Grading._onlyAid) return all;
  // Where a unit (a group shows once) falls in the list: its first member's place.
  var at = function (u: PhoneGradeUnit) {
    var ids = u.view ? u.view.members : [u.st.id];
    var best = -1;
    ids.forEach(function (m: string) {
      var i = (Grading._onlyIds as string[]).indexOf(m);
      if (i !== -1 && (best === -1 || i < best)) best = i;
    });
    return best;
  };
  var kept = all.filter(function (u: PhoneGradeUnit) {
    return at(u) !== -1;
  });
  if (Grading._onlyOrdered)
    kept.sort(function (x: PhoneGradeUnit, y: PhoneGradeUnit) {
      return at(x) - at(y);
    });
  return kept;
}
function _allUnits(cid: string, a: FvAssessment | null): PhoneGradeUnit[] {
  var students = sortStudents(getStudents(cid).slice(), 'alpha');
  var byId = {} as Record<string, FvStudent>;
  students.forEach(function (st: FvStudent) {
    byId[st.id] = st;
  });
  var units = groupGradingUnits(
    cid,
    a,
    students.map(function (st: FvStudent) {
      return st.id;
    }),
  );
  if (!units)
    return students.map(function (st: FvStudent) {
      return { st: st, label: displayName(st) };
    });
  return units.map(function (u) {
    if (u.linked)
      return {
        st: byId[u.source],
        label: collabGroupLabel(u.group),
        thumb: (u.group.kind === 'pair' ? 'P' : 'G') + (u.group.index + 1),
        view: { group: u.group, members: u.members, linked: u.linked },
      };
    return { st: byId[u.sid], label: displayNameWithLast(byId[u.sid]), separateFrom: u.separateFrom || null };
  });
}
// Which card a student is graded on: their own, or their group's.
export function studentCardIndex(cid: string, aid: string, sid: string) {
  var a = (getAssignedAssessments(cid) || []).find(function (x: FvAssessment) {
    return x.id === aid;
  });
  if (!a) return -1;
  return _swiperUnits(cid, a).findIndex(function (u: PhoneGradeUnit) {
    if (u.view) return u.view.members.indexOf(sid) !== -1 && !isGradedSeparately(a, sid);
    return u.st.id === sid;
  });
}
// The students a card's Return returns: the group's linked members, or the one student.
export function _cardReturnIds(unit: PhoneGradeUnit) {
  return unit.view ? (unit.view.linked || []).slice() : [unit.st.id];
}
// The cards' units as renderSwiper drew them: a save does not sort the class again.

export function _drawnUnits(cid: string, a: FvAssessment) {
  return Grading._drawn && Grading._drawn.cid === cid && Grading._drawn.aid === a.id
    ? Grading._drawn.units
    : _swiperUnits(cid, a);
}
