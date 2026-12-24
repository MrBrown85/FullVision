import { beforeEach, expect, it, vi } from 'vitest';
import { fileReadFor, NO_FILES } from '../model/pile.ts';
import { callOf, noticed, studentsOn } from '../model/where.ts';
import { inNow } from './adding.ts';
import { file, maple, PLACES, receiver, STUDENTS, work } from './made.ts';

vi.mock('../../../data-api/addWork.ts', async () => ({
  ...(await import('./adding.ts')).door(),
  plainName: (name: string) => name.toLowerCase(),
}));
beforeEach(() => inNow.clear());

it('notes the work that was in as a file was placed, and forgets it with the file', () => {
  inNow.set(maple, work());
  const pile = noticed(PLACES, fileReadFor(NO_FILES, file('a'), maple));
  inNow.set(maple, work({ seen: 'newer' }));
  expect(noticed(PLACES, pile).picks).toMatchObject([{ seen: 'first', choice: 'usual' }]);
  expect(noticed(PLACES, { ...pile, files: [] }).picks).toEqual([]);
});

it('gives each student their own class’s assessment', () => {
  expect(studentsOn(PLACES).map(({ assessmentId, className }) => [assessmentId, className])).toEqual(
    STUDENTS.map(({ assessmentId }) => [assessmentId, '']),
  );
});

it('calls a student by their whole name when two share a first one', () => {
  const [first] = STUDENTS;
  if (!first) throw new Error('No students.');
  const twin = { ...first, ...receiver(maple, 'River Lake') };
  expect(callOf([first, twin], maple)).toBe('River Lake');
  expect(callOf(STUDENTS, maple)).toBe('Maple');
});
