import { expect, it } from 'vitest';
import { readGrader } from '../model/grader.ts';
import { readGraderOnMac } from '../model/onMac.ts';
import { ana, ben, group, madeDoor, madePlace } from './made.ts';

it('the Mac takes no level on work graded partly for each student, which it can’t draw yet', () => {
  const place = madePlace({ studentId: ana.id });
  const read = () => readGrader(place, madeDoor({ readGradeUnits: () => [group('Group 1', ana, ben)] }));
  const apart = { isUnknown: false, each: [], apart: {} };
  expect(read()?.cards).not.toEqual([]);
  expect(readGraderOnMac(place, { readGrader: read, readRowsApart: () => apart })).toMatchObject({
    notHere: 'Part of this is graded for each student. Grade it in today’s FullVision.',
    cards: [],
    comment: null,
    grade: null,
    returning: null,
  });
  expect(readGraderOnMac(place, { readGrader: read, readRowsApart: () => null })).toEqual(read());
});
