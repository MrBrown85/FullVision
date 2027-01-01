import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { returnNow, returnQuestion } from '../model/returning.ts';

const ENG = toClassId('eng');
const [LAB, POEM] = [toAssessmentId('lab'), toAssessmentId('poem')];
const [ANA, BEN] = [toStudentId('ana'), toStudentId('ben')];

function desk() {
  const given: unknown[] = [];
  const pile = (assessmentId: typeof LAB, title: string) => ({
    assessmentId,
    title,
    toReturn: 1,
    studentIds: [ANA],
    isQuiz: false,
  });
  return {
    given,
    readInbox: () => ({ stacks: [], piles: [pile(LAB, 'Light Lab'), pile(POEM, 'Poem')], taking: [] }),
    readStudents: () => [],
    readToReturn: (_class: unknown, id: typeof LAB) =>
      id === LAB
        ? { students: [ANA, BEN], who: '', leftOut: 'Not returned: Cy, with an answer still to assess.' }
        : { students: [ANA], who: '', leftOut: '' },
    returnGrades: (_class: unknown, id: typeof LAB) => {
      given.push(id);
      return true;
    },
    someNames: (_class: unknown, students: readonly string[]) => students.join(' and '),
    returnWords: (count: number) => ({ label: `Return ${count} Graded`, question: `Return ${count} Grades Now?` }),
  };
}

it('asks once for one pile or for all, and returns only those (H2 H3)', () => {
  const door = desk();
  expect(returnQuestion(ENG, POEM, door)).toEqual({
    title: 'Return 1 Grades Now?',
    lines: [{ assessmentId: POEM, title: 'Poem', count: 1, words: 'ana', warning: '' }],
    yes: 'Return 1 Graded',
  });
  const all = returnQuestion(ENG, null, door);
  expect(all?.title).toBe('Return 3 Grades Now?');
  expect(all?.lines).toEqual([
    {
      assessmentId: LAB,
      title: 'Light Lab',
      count: 2,
      words: 'ana and ben',
      warning: 'Not returned: Cy, with an answer still to assess.',
    },
    { assessmentId: POEM, title: 'Poem', count: 1, words: 'ana', warning: '' },
  ]);
  returnNow(ENG, POEM, door);
  expect(door.given).toEqual([POEM]);
  returnNow(ENG, null, door);
  expect(door.given).toEqual([POEM, LAB, POEM]);
});
