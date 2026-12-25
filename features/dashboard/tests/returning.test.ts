import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { returnNow, returnQuestion } from '../model/returning.ts';

const ENG = toClassId('eng');
const [LAB, POEM] = [toAssessmentId('lab'), toAssessmentId('poem')];
const [ANA, BEN] = [toStudentId('ana'), toStudentId('ben')];

function desk() {
  const given: unknown[] = [];
  const pile = (assessmentId: typeof LAB, title: string) => ({ assessmentId, title, toReturn: 1 });
  return {
    given,
    readInbox: () => ({ stacks: [], piles: [pile(LAB, 'Light Lab'), pile(POEM, 'Poem')], taking: [] }),
    readStudents: () => [],
    readToReturn: (_class: unknown, id: typeof LAB) =>
      id === LAB
        ? { students: [ANA, BEN], who: '2 drafts: Ana and Ben can’t see them yet.', leftOut: '' }
        : { students: [ANA], who: '1 draft: Ana can’t see it yet.', leftOut: '' },
    returnGrades: (_class: unknown, id: typeof LAB) => {
      given.push(id);
      return true;
    },
    returnWords: (count: number) => ({ label: `Return ${count} Graded`, question: `Return ${count} Grades Now?` }),
  };
}

it('asks once for one pile or for all, and returns only those (H2 H3)', () => {
  const door = desk();
  expect(returnQuestion(ENG, POEM, door)).toEqual({
    title: 'Return 1 Grades Now?',
    message: '1 draft: Ana can’t see it yet.',
    yes: 'Return 1 Graded',
    isDanger: false,
  });
  expect(returnQuestion(ENG, null, door)?.title).toBe('Return 3 Grades Now?');
  returnNow(ENG, POEM, door);
  expect(door.given).toEqual([POEM]);
  returnNow(ENG, null, door);
  expect(door.given).toEqual([POEM, LAB, POEM]);
});
