// What a student is given: a rubric with some criteria blank is asked about before it is returned (Colin, 2026-12-30).
import { expect, it, vi } from 'vitest';
import { toAssessmentId, toRowId } from '../../../data-api/ids.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Mark } from '../../../data-api/marks.ts';
import type { ReturnState } from '../../../data-api/returns.ts';
import { caughtUp } from '../model/caughtUp.ts';
import { returnAgreed, returnChose, revisionQuestion } from '../model/returning.ts';
import { ana, ben, cell, cy, group, madeDoor, madeMark, madeMarking, madePlace, single } from './made.ts';

const NAMES = ['Ideas', 'Evidence', 'Style'];
const [IDEAS, EVIDENCE, STYLE] = [toRowId('Ideas'), toRowId('Evidence'), toRowId('Style')];
const RUBRIC = madeMarking({
  rows: NAMES.map(name => ({ id: toRowId(name), name, codes: [], words: '', levels: [] })),
});
const state = (more: Partial<ReturnState> = {}): ReturnState => ({
  stands: 'draft',
  day: '',
  isGiven: false,
  isUnassessed: false,
  canTakeBack: false,
  ...more,
});
const on = (...rows: readonly ReturnType<typeof toRowId>[]): Mark =>
  madeMark({ levels: Object.fromEntries(rows.map(id => [id, { level: 3, plusMinus: 0 }])) });
const ALL = on(IDEAS, EVIDENCE, STYLE);

type Door = Parameters<typeof madeDoor>[0];
/** What each has. Everyone's grade waits to be returned. */
function made(marks: Readonly<Record<StudentId, Mark>>, more: Door = {}) {
  const [returnGrade, returnGrades] = [vi.fn(() => true), vi.fn(() => true)];
  const door = madeDoor({
    returnGrade,
    returnGrades,
    readMarking: () => RUBRIC,
    readReturnState: () => state(),
    readMark: ({ studentId }) => marks[studentId] ?? madeMark(),
    readToReturn: (_class, _work, asked) => ({ students: asked.filter(id => marks[id]), who: 'Who.', leftOut: '' }),
    ...more,
  });
  return { door, returnGrade, returnGrades };
}
const PRESSES = ['return', 'returnNext'] as const;

it('asks before Return and Return & Next with some criteria blank, naming them, and returns once on Yes', () => {
  for (const press of PRESSES) {
    const { door, returnGrade } = made({ [ben.id]: on(IDEAS) });
    expect(returnChose(madePlace(), press, door)).toEqual({
      question: {
        title: 'Return This Grade Now?',
        message: 'Evidence and Style aren’t scored yet.',
        yes: 'Return Anyway',
        isDanger: false,
      },
      opens: null,
      told: null,
    });
    // Cancel is nothing more than this.
    expect(returnGrade).not.toHaveBeenCalled();
    const next = returnAgreed(madePlace(), press, door);
    expect(next.opens?.studentId).toBe(press === 'returnNext' ? cy.id : undefined);
    expect(returnGrade).toHaveBeenCalledExactlyOnceWith(cell);
  }
});

it('says it of one criterion, and with an answer still to assess says both', () => {
  const one = made({ [ben.id]: on(IDEAS, STYLE) });
  expect(returnChose(madePlace(), 'return', one.door).question?.message).toBe('Evidence isn’t scored yet.');
  const both = made({ [ben.id]: on(IDEAS, STYLE) }, { readReturnState: () => state({ isUnassessed: true }) });
  expect(returnChose(madePlace(), 'return', both.door).question?.message).toBe(
    'Ben has an answer still to assess. Evidence isn’t scored yet.',
  );
});

it('returns at once where nothing was left unfinished', () => {
  const some = on(IDEAS);
  const cases: Readonly<Record<string, readonly [Mark, Door]>> = {
    'every criterion scored': [ALL, {}],
    'a comment and no level': [madeMark({ comment: 'Good' }), {}],
    'points, or a mark for the whole piece': [madeMark({ points: 7 }), { readMarking: () => null }],
    'competencies and no rubric': [some, { readMarking: () => ({ ...RUBRIC, kind: 'competencies' }) }],
    excused: [{ ...some, status: 'excused', locked: true }, {}],
    missing: [{ ...some, status: 'missing', locked: true }, {}],
    'marks on the pages of a grade they have': [some, { readReturnState: () => state({ stands: 'marks' }) }],
  };
  for (const [why, [mark, more]] of Object.entries(cases)) {
    const { door, returnGrade } = made({ [ben.id]: mark }, more);
    for (const press of PRESSES) expect(returnChose(madePlace(), press, door).question, why).toBe(null);
    expect(returnGrade, why).toHaveBeenCalledTimes(2);
  }
});

it('asks of late work as of any other', () => {
  const { door } = made({ [ben.id]: { ...on(IDEAS, STYLE), status: 'late' } });
  expect(returnChose(madePlace(), 'return', door).question).not.toBe(null);
});

it('goes by what each of a group has, and never by someone graded separately', () => {
  const units = { readGradeUnits: () => [group('Group 1', ana, ben), single(cy)] };
  const said = (marks: Parameters<typeof made>[0], more: Door = {}, studentId = ben.id) =>
    returnChose(madePlace({ studentId }), 'return', made(marks, { ...units, ...more }).door).question?.message;
  // The same for all of them.
  expect(said({ [ana.id]: on(IDEAS, STYLE), [ben.id]: on(IDEAS, STYLE), [cy.id]: ALL })).toBe(
    'Evidence isn’t scored yet.',
  );
  // A row graded for each student, and not for one of them.
  expect(said({ [ana.id]: ALL, [ben.id]: on(IDEAS, STYLE), [cy.id]: ALL })).toBe('Evidence isn’t scored yet for Ben.');
  expect(said({ [ana.id]: on(IDEAS), [ben.id]: on(IDEAS, STYLE), [cy.id]: ALL })).toBe(
    'Evidence and Style aren’t scored yet for Ana. Evidence isn’t scored yet for Ben.',
  );
  // Cy's own blanks are asked about on Cy's own grade alone.
  const apart = { [ana.id]: ALL, [ben.id]: ALL, [cy.id]: on(STYLE) };
  expect(said(apart)).toBe(undefined);
  expect(said(apart, {}, cy.id)).toBe('Ideas and Evidence aren’t scored yet.');
  // Ana has hers already, and only Ben's goes.
  const onlyBen = { readToReturn: () => ({ students: [ben.id], who: 'Who.', leftOut: '' }) };
  expect(said({ [ana.id]: on(IDEAS), [ben.id]: ALL }, onlyBen)).toBe(undefined);
});

it('says in Return N Graded how many have blanks, and asks of the grade on the page alone when it has some', () => {
  const press = (marks: Parameters<typeof made>[0]) => {
    const { door, returnGrades } = made(marks);
    const { question } = returnChose(madePlace(), 'returnAll', door);
    expect(returnGrades).toHaveBeenCalledTimes(question ? 0 : 1);
    return question;
  };
  expect(press({ [ana.id]: on(IDEAS), [ben.id]: ALL, [cy.id]: on(STYLE) })).toEqual({
    title: 'Return 3 Grades Now?',
    message: 'Who. 2 students have criteria not scored yet.',
    yes: 'Return 3 Graded',
    isDanger: false,
  });
  expect(press({ [ana.id]: on(IDEAS), [ben.id]: ALL })?.message).toBe('Who. 1 student has criteria not scored yet.');
  expect(press({ [ana.id]: ALL, [ben.id]: ALL })?.message).toBe('Who.');
  expect(press({ [ben.id]: on(IDEAS, STYLE) })).toMatchObject({
    message: 'Evidence isn’t scored yet.',
    yes: 'Return Anyway',
  });
  expect(press({ [ben.id]: ALL })).toBe(null);
});

it('says it at the end of a run too, counting a student with blanks on two pieces once', () => {
  const { door } = made({ [ana.id]: on(IDEAS), [ben.id]: ALL });
  const [essay, lab] = [cell.assessmentId, toAssessmentId('lab')];
  const run = {
    show: 'toGrade' as const,
    pieces: [essay, lab].map(assessmentId => ({ assessmentId, studentIds: [ana.id, ben.id] })),
  };
  const reads = {
    ...door,
    readRunToReturn: () => ({
      pieces: [
        { assessmentId: essay, count: 2 },
        { assessmentId: lab, count: 2 },
      ],
      count: 4,
      who: 'Who.',
      leftOut: '',
    }),
  };
  expect(caughtUp(madePlace({ run }), reads).question?.message).toBe('Who. 1 student has criteria not scored yet.');
});

it('asks before Return for Revision only where it gives a grade', () => {
  const said = (mark: Mark, more: Door = {}) => revisionQuestion(cell, made({ [ben.id]: mark }, more).door)?.message;
  expect(said(on(IDEAS, STYLE))).toBe('Evidence isn’t scored yet.');
  expect(said(ALL)).toBe(undefined);
  // They have this grade already, or in a class that sends each as it is saved, there is none to give.
  expect(said(on(IDEAS), { readReturnState: () => state({ stands: 'returned' }) })).toBe(undefined);
  expect(said(on(IDEAS), { readReturnState: () => null })).toBe(undefined);
});
