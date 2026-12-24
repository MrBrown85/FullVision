import { expect, it, vi } from 'vitest';
import { toCategoryId, toClassId } from '../../../data-api/ids.ts';
import { NO_FILTERS } from '../model/filters.ts';
import type { Reads } from '../model/sheet.ts';
import { firstChoices, readSheet } from '../model/sheet.ts';
import { madeAssessment, madeColumn, madeShown, madeStudent } from './made.ts';

const CLASS = toClassId('c1');
const zed = madeStudent('s1', { name: 'Ann Zed', firstName: 'Ann', lastName: 'Zed' });
const young = madeStudent('s2', { name: 'Bo Young', firstName: 'Bo', lastName: 'Young' });
const xu = madeStudent('s3', { name: 'Cy Xu', firstName: 'Cy', lastName: 'Xu' });
const labs = { id: toCategoryId('k1'), name: 'Labs', colour: '', pill: { fill: '', words: '' }, weight: 1 };
const lab = madeAssessment('lab', {
  title: 'Lab',
  assigned: '2026-10-01',
  assignedShort: 'Oct 1',
  categoryId: labs.id,
});
const quiz = madeAssessment('quiz', {
  title: 'Quiz',
  scoring: 'points',
  outOf: 10,
  assigned: '2026-10-05',
  assignedShort: 'Oct 5',
});

const NOTHING_WAITS = { toGrade: null, toReturn: null, questions: null };
const QUIET = { draft: false, toGrade: false, revising: false, asked: null, cameIn: null };
const OVERALL = { [zed.id]: 2.1, [young.id]: 3.6, [xu.id]: 3.0 };

/** A class of three, with a lab marked on two competencies and a quiz on points. */
function door(more: Partial<Reads> = {}): Reads {
  return {
    readClassProblem: () => null,
    readClassState: () => 'here',
    canTryAgain: () => true,
    readTermShown: () => null,
    showTerm: () => undefined,
    readStudents: () => [zed, young, xu],
    readAssessments: () => [lab, quiz],
    readCategories: () => [labs],
    readNewestFirst: () => true,
    readRubricColumns: () => 'criteria',
    readColumns: (_, ids) =>
      ids.map(id =>
        id === lab.id
          ? [madeColumn('T1'), madeColumn('T2')]
          : [madeColumn('whole', { takes: 'piece', name: 'No Competency', isCode: false })],
      ),
    readWaiting: () => NOTHING_WAITS,
    takesRevisions: () => false,
    readOverall: (_, id) => {
      const level = OVERALL[id] ?? 0;
      return { grades: [{ text: String(level), level: Math.round(level) }], word: '', sortsBy: level };
    },
    readClassOverall: () => ({ text: '2.9', level: 3 }),
    readClassAverage: (_, id) => (id === quiz.id ? { text: '7.5/10', level: 3 } : { text: '3.2', level: 3 }),
    readRowAverage: () => ({ text: '', level: 0 }),
    readCellShown: (_, studentId, id) =>
      id === quiz.id
        ? madeShown({ kind: 'points', text: '8', level: 3 })
        : madeShown({ kind: 'level', text: '3', level: 3, word: 'Proficient', late: studentId === zed.id }),
    readCellWaiting: () => QUIET,
    readToReturn: () => null,
    readRowShown: () => ({ text: '3+', level: 3, word: 'Proficient +', mixed: false, wholePercent: '' }),
    readPointsShown: () => ({ points: '8', outOf: '10', percent: '80.0%', bonus: false }),
    ...more,
  };
}

const SCORES = firstChoices();

it('is always the year so far: a term chosen in Reports does not carry over (A3)', () => {
  const showTerm = vi.fn<Reads['showTerm']>();
  readSheet(CLASS, SCORES, door({ showTerm }));
  expect(showTerm).not.toHaveBeenCalled();
  readSheet(CLASS, SCORES, door({ showTerm, readTermShown: () => 2 }));
  expect(showTerm).toHaveBeenCalledExactlyOnceWith(CLASS, null);
});

it('opens on Scores, with everyone, by last name', () => {
  expect(SCORES).toEqual({ view: 'scores', order: 'lastUp', search: '', filters: NO_FILTERS, show: 'all' });
});

it('has a column for each assessment in Scores, newest first, with its heading and its Class Average', () => {
  const { pieces } = readSheet(CLASS, SCORES, door());
  expect(pieces.map(({ assessment }) => assessment.title)).toEqual(['Quiz', 'Lab']);
  expect(pieces.map(({ line }) => line)).toEqual(['Oct 5 · Out of 10', 'Oct 1']);
  expect(pieces.map(({ category }) => category?.name)).toEqual([undefined, 'Labs']);
  expect(pieces.map(({ needs }) => needs)).toEqual(['', '']);
  expect(pieces.map(({ columns }) => columns.map(({ left, width, row }) => [left, width, row]))).toEqual([
    [[0, 48, null]],
    [[48, 48, null]],
  ]);
  // Long points stack over their total to fit the column.
  expect(pieces.map(({ columns }) => columns[0]?.average)).toEqual([['7.5', '/10'], ['3.2']]);
});

it('has a row for each student, in order, with a mark on each piece and what each cell says', () => {
  const { rows, classOverall, empty } = readSheet(CLASS, SCORES, door());
  expect(rows.map(({ student }) => student.name)).toEqual(['Cy Xu', 'Bo Young', 'Ann Zed']);
  expect(rows[0]?.marks.map(({ shown }) => shown.text)).toEqual(['8', '3']);
  expect(rows[2]?.scores).toEqual([
    { level: null, points: null, tip: '', spoken: 'Ann Zed, Quiz: 8 out of 10' },
    { level: null, points: null, tip: '', spoken: 'Ann Zed, Lab: 3, Proficient, Late' },
  ]);
  expect(rows[1]?.overall.grades).toEqual([{ text: '3.6', level: 4 }]);
  expect(classOverall.text).toBe('2.9');
  expect(empty).toBeNull();
});

it('has a column for each thing the work is marked on in Competencies', () => {
  const { pieces, rows } = readSheet(CLASS, { ...SCORES, view: 'competencies' }, door());
  expect(pieces.map(({ columns }) => columns.map(({ row }) => row?.name))).toEqual([['No Competency'], ['T1', 'T2']]);
  expect(pieces.map(({ badges }) => badges)).toEqual([['/ 10'], []]);
  // A row of the work has its own average; nobody has one here.
  expect(pieces.flatMap(({ columns }) => columns.map(({ average }) => average))).toEqual([['7.5/10'], ['—'], ['—']]);
  const [quizScore, first] = rows[0]?.scores ?? [];
  expect(rows[0]?.scores).toHaveLength(3);
  expect(rows[0]?.marks).toHaveLength(2);
  expect(quizScore).toMatchObject({ points: { points: '8', percent: '80.0%' }, tip: '8/10 (80.0%)' });
  expect(first).toMatchObject({ level: { text: '3+' }, points: null, spoken: 'Cy Xu, Lab, T1: 3+, Proficient +' });
});

it('leaves the rows the search finds, and says so when it finds none', () => {
  expect(readSheet(CLASS, { ...SCORES, search: ' zed ' }, door()).rows.map(({ student }) => student.id)).toEqual([
    zed.id,
  ]);
  const none = readSheet(CLASS, { ...SCORES, search: 'nobody' }, door());
  expect(none.rows).toEqual([]);
  expect(none.empty).toEqual({ text: 'No students match “nobody”.', hint: '', wayOut: 'clearSearch' });
});

it('sorts by Overall, and says what each sort button does next', () => {
  const low = readSheet(CLASS, { ...SCORES, order: 'overallLow' }, door());
  expect(low.rows.map(({ student }) => student.name)).toEqual(['Ann Zed', 'Cy Xu', 'Bo Young']);
  expect(low.sorts).toMatchObject({ nextOverall: 'overallHigh', nextName: 'lastUp', student: { order: '' } });
  expect(readSheet(CLASS, SCORES, door()).sorts).toMatchObject({
    nextName: 'lastDown',
    nextOverall: 'overallLow',
    student: { order: 'Last Name A–Z' },
  });
});

it('shows one kind of waiting work at a time, and goes back to All when none is left', () => {
  const toGrade = { total: 1, students: [young.id], assessments: [lab.id] };
  const waits = door({ readWaiting: () => ({ ...NOTHING_WAITS, toGrade }) });
  const all = readSheet(CLASS, SCORES, waits);
  expect(all.shows.map(({ name, count, next }) => [name, count, next])).toEqual([
    ['All', null, 'all'],
    ['To Grade', 1, 'toGrade'],
  ]);
  expect(all.rows.map(({ waits: kinds }) => kinds)).toEqual([[], ['toGrade'], []]);
  expect(all.key.map(({ mark }) => mark)).toContain('toGrade');

  const only = readSheet(CLASS, { ...SCORES, show: 'toGrade' }, waits);
  expect(only.show).toBe('toGrade');
  expect(only.rows.map(({ student }) => student.id)).toEqual([young.id]);
  expect(only.pieces.map(({ assessment }) => assessment.id)).toEqual([lab.id]);
  expect(only.shows[1]?.next).toBe('all');

  const gone = readSheet(CLASS, { ...SCORES, show: 'toGrade' }, door());
  expect(gone.show).toBe('all');
  expect(gone.shows).toEqual([]);
  expect(gone.rows).toHaveLength(3);
});

it('says when an assessment needs a category', () => {
  const loose = door({ readAssessments: () => [{ ...lab, needsCategory: true }] });
  expect(readSheet(CLASS, SCORES, loose).pieces[0]).toMatchObject({ needs: 'Needs a Category' });
  expect(readSheet(CLASS, SCORES, loose).pieces[0]?.needsTip).not.toBe('');
});

it('says how many grades wait to be returned on a piece, for the students on the page', () => {
  const drafts = door({
    readToReturn: (_, id, students) =>
      id === lab.id ? { students: students.slice(0, 2), who: 'Young and Zed.', leftOut: '' } : null,
  });
  const { pieces } = readSheet(CLASS, SCORES, drafts);
  expect(pieces.map(({ returns, returnsTip }) => [returns, returnsTip])).toContainEqual([
    'Return 2 Graded',
    'Young and Zed.',
  ]);
  expect(pieces.filter(({ returns }) => returns)).toHaveLength(1);
  expect(readSheet(CLASS, SCORES, door()).pieces.every(({ returns }) => returns === '')).toBe(true);
});

it('offers the choice of rubric columns only to a class with a rubric', () => {
  expect(readSheet(CLASS, SCORES, door()).hasRubrics).toBe(false);
  const rubric = door({ readAssessments: () => [lab, { ...quiz, onRubric: true }] });
  expect(readSheet(CLASS, SCORES, rubric)).toMatchObject({ hasRubrics: true, rubrics: 'criteria', newestFirst: true });
});
