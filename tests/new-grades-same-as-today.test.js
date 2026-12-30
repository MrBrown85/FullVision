/**
 * Grades: the new grade code (layer/grades/) gives every student the grade today's does (shared/calc.ts), on made-up
 * classes. FC_RUNS sets how many, FC_SEED which.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearClass } from './helpers/pin-save-paths.js';
import { asNew, CID, dice, loadToday, oddClass, STUDENTS, TODAY } from './helpers/odd-graded-class.js';
import * as shown from './helpers/grades-shown.js';
import { openGrades } from '../layer/grades/grades.ts';

const { paper } = shown;
const RUNS = Number(process.env.FC_RUNS || 150);
const SEED = Number(process.env.FC_SEED || 20261227);
const LIMIT = { timeout: 20000 + RUNS * 50 };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00-08:00`));
});
afterEach(() => {
  vi.useRealTimers();
  clearClass(CID);
  localStorage.clear();
  clearProfCache();
});

const VIEWS = [
  { which: 'all', term: null },
  { which: 'all', term: 1 },
  { which: 'all', term: 2 },
  { which: 'returned', term: null },
  { which: 'all', term: null, isMissingLeftOut: true },
];

function todays({ settings, pieces }, student) {
  const course = getCourseLetterData(CID, student);
  const percent = work => getAssessmentGroupPercentage(CID, student, work)?.pct;
  return {
    course: [course.Q, course.R, course.S].map(paper),
    overall: paper(getOverallProficiency(CID, student)),
    folders: settings.folders.map(({ id }) => paper(getGroupProficiency(CID, student, id))),
    competencies: settings.competencies.map(({ id }) => [
      paper(getSectionProficiency(CID, student, id)),
      paper(getSectionProficiencyRaw(CID, student, id)),
      inCountingOrder(CID, getTagScores(CID, student, id)).map(({ assessmentId, score }) => [
        assessmentId,
        paper(score),
      ]),
    ]),
    work: _scopedAssessments(CID).map(a => [
      a.id,
      paper(getAssessmentOverallScore(CID, student, a.id)),
      paper(percent([a])),
    ]),
  };
}

function newer({ settings, pieces }, grades, student) {
  const { level, percent, letter } = grades.course(student);
  const work = pieces.flatMap(({ id }) => grades.work.filter(piece => piece.id === id));
  return {
    course: [level, percent, letter].map(paper),
    overall: paper(grades.overall(student)),
    folders: settings.folders.map(({ id }) => paper(grades.folder(student, id))),
    competencies: settings.competencies.map(({ id }) => [
      paper(grades.competency(student, id)),
      paper(grades.workedOut(student, id)),
      grades.evidence(student, id).map(({ piece, value }) => [piece.id, paper(value)]),
    ]),
    work: work.map(a => [a.id, paper(grades.levelOn(student, a)), paper(grades.percentOf(student, [a]))]),
  };
}

/** Everything shown of a class, from today's code and then from the new. */
function* bothOf(odd, grades, term) {
  yield ['words', shown.todaysWords(), shown.newWords(grades)];
  for (const student of STUDENTS)
    yield [student, shown.todaysStudent(odd, student, term), shown.newStudent(odd, grades, student, term)];
  for (const { id } of odd.pieces) yield [id, shown.todaysPiece(odd, id), shown.newPiece(grades, id)];
  yield ['class', shown.todaysClass(odd, term), shown.newClass(odd, grades, term)];
}

it('every figure and word shown of a class is the one today’s app shows', LIMIT, () => {
  const d = dice(SEED + 1);
  for (let run = 0; run < RUNS; run++) {
    const odd = oddClass(d);
    const { of, kept } = asNew(odd);
    const term = d.of([null, null, 1, 2]);
    loadToday(odd, 'all');
    setActiveTerm(CID, term);
    const until = of.terms.find(({ number }) => number === term)?.ends ?? null;
    for (const [what, now, newer] of bothOf(odd, openGrades(of, kept, { which: 'all', until }), term))
      expect(newer, JSON.stringify({ run, term, what })).toEqual(now);
    setActiveTerm(CID, null);
  }
});

it('every grade is the one today’s app gives', LIMIT, () => {
  const d = dice(SEED);
  for (let run = 0; run < RUNS; run++) {
    const odd = oddClass(d);
    const { of, kept } = asNew(odd);
    for (const { which, term, isMissingLeftOut } of VIEWS) {
      loadToday(odd, which);
      setActiveTerm(CID, term);
      const until = of.terms.find(({ number }) => number === term)?.ends ?? null;
      const grades = openGrades(of, kept, { which, until, leftOut: () => Boolean(isMissingLeftOut) });
      for (const student of STUDENTS) {
        const now = isMissingLeftOut
          ? withMissingLeftOut(student, null, () => todays(odd, student))
          : todays(odd, student);
        expect(newer(odd, grades, student), JSON.stringify({ run, which, term, isMissingLeftOut, student })).toEqual(
          now,
        );
      }
      setActiveTerm(CID, null);
    }
  }
});
