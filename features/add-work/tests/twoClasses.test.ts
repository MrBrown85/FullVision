// A second class turned on or off: no file goes to another student by itself.
import { expect, it, vi } from 'vitest';
import type { FileMatch, Receiver } from '../../../data-api/addWork.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toClassId, toStudentId } from '../../../data-api/ids.ts';
import { matchIn } from '../model/match.ts';
import { fileMoved, fileRead, NO_FILES } from '../model/pile.ts';
import { forKept, secondClassOff, secondClassOn } from '../model/twoClasses.ts';
import { ash, certain, CLASS, EVERYONE, file, LAB, maple, match, PLACES, receiver, river } from './made.ts';

const OTHER = { classId: toClassId('other'), assessmentId: toAssessmentId('their lab') };
const twin = toStudentId('twin');
const both = [...PLACES, OTHER];

vi.mock('../model/match.ts', () => ({ matchIn: vi.fn() }));
vi.mock('../../../data-api/addWork.ts', () => ({
  MOST_PAGES: 30,
  compareFileNames: (a: string, b: string) => a.localeCompare(b),
  readReceivers: (classId: ClassId, assessmentId: AssessmentId): readonly Receiver[] =>
    String(classId) === 'other' ? [receiver(twin, 'Maple Stone')] : String(assessmentId) === 'essay' ? [] : EVERYONE,
}));
vi.mock('../../../data-api/classes.ts', () => ({
  readClass: (id: string) => ({ name: id === 'other' ? 'Block B' : 'Block A' }),
}));
vi.mock('../../../data-api/assessments.ts', () => ({ readAssessment: (_: string, id: string) => ({ title: id }) }));

const place = (pile: ReturnType<typeof fileRead>) => pile.files.map(({ id, studentId }) => [id, studentId]);

it('sends back a file whose name both classes have, and leaves one the teacher placed (P8 P9)', () => {
  let pile = fileRead(NO_FILES, file('a'), certain(maple));
  pile = fileMoved(fileRead(pile, file('b'), certain(ash)), 'b', river);
  const two: FileMatch = match({ kind: 'many', studentIds: [maple, twin], count: 2 });
  vi.mocked(matchIn).mockReturnValue(two);
  const { pile: now, said } = secondClassOn(both, pile);
  expect(place(now)).toEqual([
    ['b', river],
    ['a', null],
  ]);
  expect(said).toBe('Both classes are listed. 1 file went back to Waiting for a Student.');
});

it('puts the second class’s files back to waiting when it is turned off, on nobody (P10)', () => {
  vi.mocked(matchIn).mockReturnValue(certain(maple));
  const { pile, said } = secondClassOff(both, fileRead(NO_FILES, file('a'), certain(twin)));
  expect(place(pile)).toEqual([['a', null]]);
  expect(said).toBe('1 file from Block B went back to Waiting for a Student.');
});

it('keeps what a file is For only where the student is in it, and says so (Q5)', () => {
  const pile = fileRead(NO_FILES, file('a'), certain(maple));
  const essay = { classId: CLASS, assessmentId: toAssessmentId('essay') };
  const late = { ...pile, files: pile.files.map(each => ({ ...each, forPlace: essay })) };
  const now = forKept(PLACES, late, 'a', maple);
  expect(now.files[0]?.forPlace).toBeNull();
  expect(now.notes[0]?.words).toBe(`a.jpg was for essay, which Maple Stone is not part of. It is for ${LAB}.`);
});
