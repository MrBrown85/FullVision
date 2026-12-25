import { expect, it, vi } from 'vitest';
import type { AssessmentId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';
import { caughtUp, runReturned } from '../model/caughtUp.ts';
import type { GraderPlace } from '../model/queue.ts';
import { pieceBeside, stepsShown } from '../model/show.ts';
import { ana, ben, cy, madeWork, madeDoor, madePlace } from './made.ts';

const [ESSAY, GONE, LAB] = [toAssessmentId('essay'), toAssessmentId('gone'), toAssessmentId('lab')];
const LEFT = toStudentId('left');
const title = (id: AssessmentId) => (id === ESSAY ? 'Essay' : 'Lab Report');
const door = (toGrade = [ana.id, ben.id, cy.id]) =>
  madeDoor({
    readAssessment: (_class, id) => (id === GONE ? null : { ...madeWork(), id, title: title(id) }),
    readReturnLists: () => ({ toReturn: [], returned: [], notIn: [], takesWork: true, toGrade }),
  });
const run: GraderPlace['run'] = {
  show: 'toGrade',
  pieces: [
    { assessmentId: ESSAY, studentIds: [ana.id, ben.id] },
    { assessmentId: GONE, studentIds: [ana.id] },
    { assessmentId: LAB, studentIds: [cy.id, ana.id] },
  ],
};
const on = (assessmentId: AssessmentId, studentId = ben.id, order = [ana.id, ben.id]): GraderPlace =>
  madePlace({ assessmentId, studentId, order, run, show: 'toGrade' });

it('goes on into the next piece still there, back into the one before, and ends in Finish (C17–C20 C22)', () => {
  const [, next] = stepsShown(on(ESSAY), door());
  expect(next).toMatchObject({ label: 'Next: Lab Report', studentId: cy.id, piece: LAB, isFinish: false });
  expect(stepsShown(on(ESSAY, ana.id), door())[1]).toMatchObject({ studentId: ben.id, piece: null });
  expect(pieceBeside(on(ESSAY), 1, door())).toMatchObject({
    assessmentId: LAB,
    studentId: cy.id,
    order: [cy.id, ana.id],
    show: 'toGrade',
  });
  const [previous, last] = stepsShown(on(LAB, ana.id, [cy.id, ana.id]), door());
  expect(last).toMatchObject({ label: 'Finish', studentId: null, isFinish: true });
  expect(previous).toMatchObject({ studentId: cy.id, piece: null });
  expect(stepsShown(on(LAB, cy.id, [cy.id, ana.id]), door())[0]).toMatchObject({ piece: ESSAY, studentId: ben.id });
  // None of its students is in the class now.
  const moved = {
    ...run,
    pieces: run.pieces.map(each => ({ ...each, studentIds: each.assessmentId === LAB ? [LEFT] : each.studentIds })),
  };
  expect(stepsShown({ ...on(ESSAY), run: moved }, door())[1]).toMatchObject({ studentId: null, isFinish: true });
  // Outside a run the last student is the end.
  expect(
    stepsShown(madePlace({ assessmentId: ESSAY, studentId: ben.id, order: [ana.id, ben.id] }), door())[1],
  ).toMatchObject({ studentId: null, isFinish: false });
});

it('counts what waits on each piece, asks once for all of it, and returns the run’s pieces alone (C22–C24)', () => {
  const reads = {
    readAssessment: door().readAssessment,
    readRunToReturn: () => ({
      pieces: [
        { assessmentId: ESSAY, count: 3 },
        { assessmentId: LAB, count: 1 },
      ],
      count: 4,
      who: '4 drafts: Ana, Ben and Cy can’t see them yet.',
      leftOut: '',
    }),
    returnWords: (count: number) => ({ label: `Return ${count} Graded`, question: `Return ${count} Grades Now?` }),
  };
  expect(caughtUp(on(LAB), reads)).toEqual({
    pieces: [
      { title: 'Essay', count: '3 graded' },
      { title: 'Lab Report', count: '1 graded' },
    ],
    returns: 'Return 4 Graded',
    question: {
      title: 'Return 4 Grades Now?',
      message: '4 drafts: Ana, Ben and Cy can’t see them yet.',
      yes: 'Return 4 Graded',
      isDanger: false,
    },
  });
  const none = { ...reads, readRunToReturn: () => ({ pieces: [], count: 0, who: '', leftOut: '' }) };
  expect(caughtUp(on(LAB), none)).toEqual({ pieces: [], returns: null, question: null });
  const returnRun = vi.fn();
  runReturned(on(LAB), { returnRun });
  expect(returnRun).toHaveBeenCalledWith(on(LAB).classId, [ESSAY, GONE, LAB]);
});
