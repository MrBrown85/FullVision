import { expect, it } from 'vitest';
import type { GradeUnit } from '../../../data-api/groups.ts';
import type { Student } from '../../../data-api/students.ts';
import { sameAs } from '../model/offers.ts';
import { ana, ben, cell, cy, group, madeDoor, madeMarked, ROW, single } from './made.ts';

/** What `open` is offered when each of the class has these comments. */
function offered(open: Student, comments: Readonly<Record<string, string>>, units: readonly GradeUnit[] | null = null) {
  const door = madeDoor({
    readGradeUnits: () => units,
    readMarked: (_class, id) =>
      madeMarked({ comments: { [ROW]: { comment: comments[id] ?? '', wentBeyond: 'Not this.', own: 'Nor this.' } } }),
  });
  return sameAs({ ...cell, studentId: open.id }, ROW, door).map(({ who, text }) => `${who}: ${text}`);
}

it('offers what others were given on the criterion, those above first and nearest first, each once (N13)', () => {
  const comments = { ana: 'Name a source.', ben: 'Add a date.', cy: 'Say why.' };
  expect(offered(cy, comments)).toEqual(['Ben: Add a date.', 'Ana: Name a source.']);
  expect(offered(ben, comments)).toEqual(['Ana: Name a source.', 'Cy: Say why.']);
  expect(offered(ben, { ana: 'Say why.', cy: 'Say why.' })).toEqual(['Ana: Say why.']);
  expect(offered(ben, { ben: 'Add a date.' })).toEqual([]);
});

it('changes the name to this student’s, and only the whole name (N13, decision 8)', () => {
  expect(offered(ben, { ana: 'Ana, add Ana’s date to the Analysis.' })).toEqual([
    'Ana: Ben, add Ben’s date to the Analysis.',
  ]);
  // The same words, once each says Ben.
  expect(offered(ben, { ana: 'Good, Ana.', cy: 'Good, Cy.' })).toEqual(['Ana: Good, Ben.']);
});

it('offers a group’s comment once under its name, and to or from a group none with a name in it (N13)', () => {
  const units = [group('Group 1', ana, ben), single(cy)];
  expect(offered(cy, { ana: 'Say why.', ben: 'Say why.' }, units)).toEqual(['Group 1: Say why.']);
  expect(offered(cy, { ana: 'Ben led this.' }, units)).toEqual([]);
  expect(offered(ben, { ana: 'Their own.', cy: 'Say why.' }, units)).toEqual(['Cy: Say why.']);
  expect(offered(ben, { cy: 'Cy, say why.' }, units)).toEqual([]);
});
