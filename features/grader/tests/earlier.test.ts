import { expect, it } from 'vitest';
import { toAssessmentId, toClassId, toMomentId, toPartId, toStudentId } from '../../../data-api/ids.ts';
import type { EarlierMoments, Moment, Recording } from '../../../data-api/recordings.ts';
import { readOpened } from '../model/earlier.ts';

const cell = { classId: toClassId('class'), assessmentId: toAssessmentId('work'), studentId: toStudentId('ana') };
const part = (id: string, length: number) => ({ id: toPartId(id), name: '', length, speakers: [], loudness: [] });
const first = { parts: [part('one', 1000), part('two', 1000)], day: '', againDay: '', sentAt: 'again' };
const recording: Recording = {
  owner: cell.studentId,
  parts: [part('one', 1000), part('new', 5000)],
  people: [],
  link: null,
  length: '',
  day: '',
  first,
};

it('moves the comments made on the first sending to where they fall now, once (J37)', () => {
  const kept: readonly Moment[] = [{ id: toMomentId('a'), at: 1500, rowId: null, text: 'Slower.' }];
  let earlier: EarlierMoments = { moments: kept, areMoved: false };
  const door = {
    readMoments: () => kept,
    readEarlier: () => earlier,
    keepEarlier: (_cell: unknown, _owner: unknown, _sentAt: string, moments: readonly Moment[]) => {
      earlier = { moments, areMoved: true };
      return true;
    },
  };
  expect(readOpened(cell, recording, false, door)).toMatchObject({ moments: [{ at: 1000 }], isMoved: true });
  expect(readOpened(cell, recording, false, door)).toMatchObject({ moments: kept, earlier: ['a'], isMoved: false });
  expect(readOpened(cell, recording, true, door).moments).toEqual(kept);
});
