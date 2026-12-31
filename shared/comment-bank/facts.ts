/* What FullVision has for one student's report, read from the class. */
import { nextLetter } from '../../layer/grades/scale.ts';
import { CommentBankFamilies } from '../comment-bank-families.ts';
import { commentSource } from '../comment-source.ts';
import type { CbRead } from '../comment-source.ts';
import { BC_DESIGNATIONS } from '../constants.ts';
import { displayNameFirst } from '../names-and-dates.ts';
import { getPronouns } from '../pronoun-sets.ts';
import { StudentVoice } from '../student-voice.ts';
import { classLines } from './class-lines.ts';
import { deadlineOk } from './deadline.ts';
import { notHandedIn } from './not-handed-in.ts';
import { loadSets } from './skills.ts';
import { _answer, tenths, word } from './words.ts';

/* The kind of class: shared/comment-bank-families.ts. */
export const familyOf = CommentBankFamilies.familyOf;

/* The name and pronouns a sentence about this student uses. */
export function studentRef(student: FvStudent) {
  const p = getPronouns(student);
  return { name: displayNameFirst(student), pronouns: p, onFile: p.onFile };
}

function _dayOf(v: unknown) {
  return v ? String(v).slice(0, 10) : '';
}

/* The student's own words. */
function _voiceOf(entries: unknown[]): CbVoice {
  const prof = (entries.length
    ? StudentVoice.profile(entries as Parameters<typeof StudentVoice.profile>[0])
    : null) as unknown as CbProfile | null;
  const about = prof && prof.about;
  const checkin = prof && prof.checkin;
  const aboutGoal = about ? _answer(about.goal).split(/\n\s*\n/)[0] : '';
  return {
    entries: entries,
    profile: prof,
    good: about ? _answer(about.goodAt) : '',
    hard: about ? _answer(about.hard) : '',
    goal: (checkin && _answer(checkin.coreGoal)) || aboutGoal,
    goalStatus: checkin && checkin.status ? _answer(checkin.status) : '',
    plan: checkin ? _answer(checkin.next) : '',
    private: about ? _answer(about.note) : '',
  };
}

/* The course grade for the grade sentence: the class's grading style,
   the letter and % as shown, the band above, and the scored pieces
   (gradeOf). */
function _gradeOf(cid: string, student: FvStudent, mode: string, has: CbRead): CbFacts['grade'] {
  const grade = has.letter;
  // The designations that offer language or IEP goals.
  const des = student.designations || [];
  return {
    mode: mode,
    letter: grade && grade.letter,
    pct: grade && grade.percent,
    next: grade && nextLetter(grade.percent),
    pieces: has.pieces,
    termPieces: has.termPieces,
    // What the report prints for the grade and the IE's deadline.
    basis: has.basis,
    ieDeadline: has.ieDeadline,
    // false while no date is picked or the saved one has passed or falls
    // after the school year: the comment says no deadline until one is.
    ieDeadlineOk: deadlineOk(cid, has.ieDeadline),
    ieAllowed: ieAllowed(cid),
    marked: has.marked,
    ell: des.indexOf('ELL') >= 0,
    iep: des.some(function (c) {
      return (
        !!(BC_DESIGNATIONS as Record<string, { iep?: boolean }>)[c] &&
        !!(BC_DESIGNATIONS as Record<string, { iep?: boolean }>)[c].iep
      );
    }),
  };
}

/* The year's totals, as the teacher typed them (Colin, 2026-11-25: "the
   year's total", "so far this year"). absentTerm and lateTerm are this
   term's share, which only a retired "this term" sentence is checked
   against (_failed). */
function _awayOf(att: CbAttendance) {
  return {
    absent: att.absences,
    late: att.lates,
    absentTerm: att.termUnknown ? att.absences : att.absencesThisTerm,
    lateTerm: att.termUnknown ? att.lates : att.latesThisTerm,
  };
}

/* What the comment says about a student, from what the gradebook has for
   them (CbRead, shared/comment-source.ts). */
export function facts(cid: string, student: FvStudent, termId: string): CbFacts {
  loadSets();
  const has = commentSource().read(cid, student, termId);
  const { mode, name: course } = commentSource().course(cid);
  const grade = has.letter;
  // The class's support lines, closing sentence and late-work line, and
  // this student's own support pick for this report (plan PR 8).
  const family = familyOf(cid);
  const pronouns = getPronouns(student);

  return {
    cid: cid,
    sid: student.id,
    name: displayNameFirst(student),
    first: student.firstName || displayNameFirst(student),
    course: course || '',
    family: family,
    pronouns: pronouns,
    pronounsOnFile: pronouns.onFile,
    comps: has.comps,
    work: has.work,
    record: has.record,
    notHandedIn: notHandedIn(has.notIn, function (a) {
      return a.d;
    }),
    // How many of the missing pieces fall outside the term: the comment
    // then says no "this term" about them.
    missingOutsideTerm: has.missingOutsideTerm,
    lastReport: has.lastReport,
    voice: _voiceOf(has.entries),
    confidence: has.confidence,
    overall: has.overall,
    standing: mode !== 'letter' && has.overall > 0 ? word(has.overall) : '',
    letter: grade ? (/^[AFI]/.test(grade.letter) ? 'an ' : 'a ') + grade.letter + ' (' + grade.percent + '%)' : '',
    grade: _gradeOf(cid, student, mode, has),
    defaultFocusId: has.defaultFocusId,
    focusId: has.focusId,
    bestPickId: has.bestPickId,
    strengthPickId: has.strengthPickId,
    ..._awayOf(has.attendance),
    habits: has.habits,
    // When the student joined the class (enrollment.enrolled_at).
    enrolled: _dayOf(student.enrolledDate),
    classStart: has.classStart,
    termStart: has.termStart,
    classLines: classLines(cid, student.id, termId, family),
  };
}

/* Whether a class can report IE: a Letter or Both class (grades 10–12);
   a class whose grade level is set and below 10 cannot. */
function ieAllowed(cid: string) {
  const course = commentSource().course(cid);
  if (course.mode === 'proficiency') return false;
  const grades = String(course.gradeLevel || '').match(/\d+/g);
  return (
    !grades ||
    grades.some(function (g) {
      return Number(g) >= 10;
    })
  );
}

/* The Focus Area choices: the report's Focus Area first, then the
   competencies whose level changed most this term, ties to the lowest now.
   A Focus Area the teacher saved is always one of them (in the last place
   when it is no longer in the top three), so the comment and the printed
   report never disagree. */
export function focusOptions(f: CbFacts, picked: string | null | undefined) {
  const withLevels = f.comps.filter(function (c) {
    return c.start > 0 && c.now > 0;
  });
  const sorted = withLevels.slice().sort(function (a, b) {
    const ca = Math.abs(tenths(a.now) - tenths(a.start));
    const cb = Math.abs(tenths(b.now) - tenths(b.start));
    return cb - ca || a.now - b.now;
  });
  const first = withLevels.find(function (c) {
    return c.id === (f.defaultFocusId || f.focusId);
  });
  const out = first ? [first] : [];
  sorted.forEach(function (c) {
    if (out.length < 3 && out.indexOf(c) < 0) out.push(c);
  });
  const saved =
    picked &&
    f.comps.find(function (c) {
      return c.id === picked;
    });
  if (saved && out.indexOf(saved) < 0) {
    if (out.length >= 3) out.pop();
    out.push(saved);
  }
  return out;
}
